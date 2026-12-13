import { AgentMail, AgentMailClient, serialization } from "agentmail";
import { Webhook } from "svix";

/**
 * AgentMail gives the MA3AK coach agent its own email address: it creates one
 * inbox, sends from it, and answers replies. AgentMail posts new mail to
 * /api/agent/email/webhook as a Svix-signed event, verified before we act on it.
 *
 * AGENTMAIL_API_KEY is the only required setting; AGENTMAIL_WEBHOOK_SECRET comes
 * from the webhook you register in the AgentMail console.
 */

const INBOX_CLIENT_ID = "ma3ak-coach-inbox-v1";
const MAX_REMEMBERED_EVENTS = 200;
/** Senders that must never get an automatic answer, or two inboxes would answer each other forever. */
const NO_REPLY_PATTERN = /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster)@/i;

let client: AgentMailClient | undefined;
let inboxPromise: Promise<AgentMail.inboxes.Inbox> | undefined;
const handledEventIds = new Set<string>();

export function isAgentMailConfigured(): boolean {
  return Boolean(process.env.AGENTMAIL_API_KEY);
}

export function getAgentMailClient(): AgentMailClient {
  if (!process.env.AGENTMAIL_API_KEY) {
    throw new Error("AGENTMAIL_API_KEY is not configured in environment secrets.");
  }
  if (!client) {
    client = new AgentMailClient({ apiKey: process.env.AGENTMAIL_API_KEY });
  }
  return client;
}

/**
 * The agent's inbox, created on first use. clientId keeps the create call
 * idempotent so a retried request cannot leave us with two inboxes.
 */
export async function getAgentInbox(): Promise<AgentMail.inboxes.Inbox> {
  if (!inboxPromise) {
    inboxPromise = getAgentMailClient()
      .inboxes.create({
        clientId: INBOX_CLIENT_ID,
        displayName: "MA3AK Coach",
      })
      .catch((error: unknown) => {
        inboxPromise = undefined;
        throw error;
      });
  }
  return inboxPromise;
}

export interface AgentMailSendInput {
  to?: string | string[];
  subject?: string;
  text: string;
  html?: string;
  /** When set, the agent replies inside that message's thread instead of starting a new one. */
  replyToMessageId?: string;
}

export interface AgentMailSendResult {
  inboxId: string;
  inboxEmail: string;
  messageId: string;
  threadId: string;
  reply: boolean;
}

export async function sendAgentMail(input: AgentMailSendInput): Promise<AgentMailSendResult> {
  const inbox = await getAgentInbox();
  const messages = getAgentMailClient().inboxes.messages;

  const sent = input.replyToMessageId
    ? await messages.reply(inbox.inboxId, input.replyToMessageId, {
        to: input.to,
        text: input.text,
        html: input.html,
      })
    : await messages.send(inbox.inboxId, {
        to: input.to,
        subject: input.subject,
        text: input.text,
        html: input.html,
      });

  return {
    inboxId: inbox.inboxId,
    inboxEmail: inbox.email,
    messageId: sent.messageId,
    threadId: sent.threadId,
    reply: Boolean(input.replyToMessageId),
  };
}

/** Returns why a message must stay unanswered, or undefined when the agent should answer it. */
function unansweredReason(message: {
  from: string;
  inboxId: string;
  headers?: Record<string, string>;
}): string | undefined {
  const sender = (message.from.match(/<([^>]+)>/)?.[1] ?? message.from).trim().toLowerCase();
  if (!sender) {
    return "message has no sender";
  }
  if (sender === message.inboxId.trim().toLowerCase()) {
    return "message came from the agent's own inbox";
  }
  if (NO_REPLY_PATTERN.test(sender)) {
    return "sender is a no-reply address";
  }
  for (const [name, value] of Object.entries(message.headers ?? {})) {
    if (name.toLowerCase() === "auto-submitted" && value.trim().toLowerCase() !== "no") {
      return "message is auto-submitted";
    }
  }
  return undefined;
}

export type AgentMailWebhookPayload = Record<string, unknown>;

/** Verifies the svix-id / svix-timestamp / svix-signature headers against the raw body. */
export function verifyAgentMailWebhook(
  rawBody: Buffer | string,
  headers: Record<string, string | string[] | undefined>
): AgentMailWebhookPayload {
  const signingSecret = process.env.AGENTMAIL_WEBHOOK_SECRET;
  if (!signingSecret) {
    throw new Error("AGENTMAIL_WEBHOOK_SECRET is not configured in environment secrets.");
  }

  const normalizedHeaders: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (typeof value === "string") {
      normalizedHeaders[name] = value;
    } else if (Array.isArray(value)) {
      normalizedHeaders[name] = value.join(", ");
    }
  }

  // svix only verifies; parse the body ourselves once the signature checks out.
  new Webhook(signingSecret).verify(rawBody, normalizedHeaders);

  const payload: unknown = JSON.parse(
    typeof rawBody === "string" ? rawBody : rawBody.toString("utf8")
  );
  if (typeof payload !== "object" || payload === null) {
    throw new Error("AgentMail webhook payload is not a JSON object.");
  }
  return payload as AgentMailWebhookPayload;
}

export interface AgentMailEventResult {
  acted: boolean;
  eventId?: string;
  eventType?: string;
  replyText?: string;
  skippedReason?: string;
}

/** Acts on a verified event: a reply to the agent gets a threaded answer from the inbox. */
export async function handleAgentMailEvent(
  event: AgentMailWebhookPayload
): Promise<AgentMailEventResult> {
  const eventType = typeof event.event_type === "string" ? event.event_type : "";
  const eventId = typeof event.event_id === "string" ? event.event_id : "";

  if (eventType !== "message.received") {
    return { acted: false, eventId, eventType, skippedReason: "unhandled event type" };
  }
  if (eventId && handledEventIds.has(eventId)) {
    return { acted: false, eventId, eventType, skippedReason: "duplicate event" };
  }

  const received = serialization.events.MessageReceivedEvent.parseOrThrow(event);
  const message = received.message;

  // Replying to our own mail or to an auto-responder would start a mail loop.
  const unanswered = unansweredReason(message);
  if (unanswered) {
    return { acted: false, eventId, eventType, skippedReason: unanswered };
  }

  const subject = message.subject?.trim();

  const replyText = [
    "أهلاً بك في معاك 👋",
    subject
      ? `وصلتنا رسالتك بعنوان «${subject}»، وسيتم الرد عليك من نفس المحادثة.`
      : "وصلتنا رسالتك، وسيتم الرد عليك من نفس المحادثة.",
    "",
    "Hi from MA3AK — your message reached our coach inbox and we'll follow up in this thread.",
  ].join("\n");

  await getAgentMailClient().inboxes.messages.reply(message.inboxId, message.messageId, {
    text: replyText,
  });

  if (eventId) {
    rememberEvent(eventId);
  }

  return { acted: true, eventId, eventType, replyText };
}

function rememberEvent(eventId: string): void {
  handledEventIds.add(eventId);
  if (handledEventIds.size > MAX_REMEMBERED_EVENTS) {
    const oldest = handledEventIds.values().next().value;
    if (oldest) {
      handledEventIds.delete(oldest);
    }
  }
}
