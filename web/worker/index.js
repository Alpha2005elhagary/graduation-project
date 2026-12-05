// MA3AK — Cloudflare Worker entry.
// Serves the built SPA (dist/) and implements the account API on D1 so the
// site works without the local Express server. AI endpoints are not ported:
// they answer 503 and the UI falls back to its local heuristics.

const encoder = new TextEncoder();

const PBKDF2_ITERATIONS = 100000;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function toHex(bytes) {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

function randomHex(byteLength) {
  return toHex(crypto.getRandomValues(new Uint8Array(byteLength)));
}

function randomOtp() {
  const buf = crypto.getRandomValues(new Uint32Array(1));
  return String(100000 + (buf[0] % 900000));
}

async function hashPassword(password, saltHex) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: encoder.encode(saltHex),
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    key,
    256
  );
  return toHex(new Uint8Array(bits));
}

async function hashOtp(otp, saltHex) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(`${saltHex}:${otp}`)
  );
  return toHex(new Uint8Array(digest));
}

function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function msg(lang, ar, en) {
  return lang === "ar" ? ar : en;
}

async function readBody(request) {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? body : {};
  } catch {
    return {};
  }
}

let schemaReady = null;

function ensureSchema(db) {
  if (!schemaReady) {
    schemaReady = db
      .batch([
        db.prepare(
          `CREATE TABLE IF NOT EXISTS users (
             email TEXT PRIMARY KEY,
             first_name TEXT NOT NULL DEFAULT '',
             last_name TEXT NOT NULL DEFAULT '',
             password_salt TEXT NOT NULL,
             password_hash TEXT NOT NULL,
             created_at INTEGER NOT NULL
           )`
        ),
        db.prepare(
          `CREATE TABLE IF NOT EXISTS password_resets (
             email TEXT PRIMARY KEY,
             otp_salt TEXT NOT NULL,
             otp_hash TEXT NOT NULL,
             expires_at INTEGER NOT NULL,
             attempts INTEGER NOT NULL DEFAULT 0
           )`
        ),
      ])
      .catch((error) => {
        schemaReady = null;
        throw error;
      });
  }
  return schemaReady;
}

async function handleRegister(request, env) {
  const body = await readBody(request);
  const lang = body.lang === "en" ? "en" : "ar";
  const firstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 60) : "";
  const lastName = typeof body.lastName === "string" ? body.lastName.trim().slice(0, 60) : "";
  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";

  if (!firstName) {
    return json({ error: msg(lang, "الاسم الأول مطلوب.", "First name is required.") }, 400);
  }
  if (!isValidEmail(email)) {
    return json(
      {
        error: msg(lang, "يرجى إدخال بريد إلكتروني صحيح.", "Please enter a valid email address."),
      },
      400
    );
  }
  if (password.length < 6 || password.length > 128) {
    return json(
      {
        error: msg(
          lang,
          "كلمة المرور يجب أن تكون 6 أحرف على الأقل.",
          "Password must be at least 6 characters."
        ),
      },
      400
    );
  }

  await ensureSchema(env.DB);

  const existing = await env.DB.prepare("SELECT email FROM users WHERE email = ?1")
    .bind(email)
    .first();
  if (existing) {
    return json(
      {
        error: msg(
          lang,
          "هذا البريد الإلكتروني مسجل بالفعل. جرّب تسجيل الدخول.",
          "This email is already registered. Please sign in instead."
        ),
      },
      409
    );
  }

  const salt = randomHex(16);
  const passwordHash = await hashPassword(password, salt);

  await env.DB.prepare(
    "INSERT INTO users (email, first_name, last_name, password_salt, password_hash, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)"
  )
    .bind(email, firstName, lastName, salt, passwordHash, Date.now())
    .run();

  return json({
    ok: true,
    user: {
      email,
      firstName,
      lastName,
      fullName: [firstName, lastName].filter(Boolean).join(" "),
    },
  });
}

async function handleLogin(request, env) {
  const body = await readBody(request);
  const lang = body.lang === "en" ? "en" : "ar";
  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";

  if (!isValidEmail(email) || !password.length) {
    return json(
      {
        error: msg(
          lang,
          "البريد الإلكتروني وكلمة المرور مطلوبان.",
          "Email and password are required."
        ),
      },
      400
    );
  }

  await ensureSchema(env.DB);

  const user = await env.DB.prepare(
    "SELECT email, first_name, last_name, password_salt, password_hash FROM users WHERE email = ?1"
  )
    .bind(email)
    .first();

  const invalid = () =>
    json(
      {
        error: msg(
          lang,
          "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
          "Invalid email or password."
        ),
      },
      401
    );

  if (!user) return invalid();

  const candidate = await hashPassword(password, user.password_salt);
  if (candidate !== user.password_hash) return invalid();

  return json({
    ok: true,
    user: {
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name,
      fullName: [user.first_name, user.last_name].filter(Boolean).join(" "),
    },
  });
}

async function handleForgotPassword(request, env) {
  const body = await readBody(request);
  const lang = body.lang === "en" ? "en" : "ar";
  const email = normalizeEmail(body.email);

  if (!isValidEmail(email)) {
    return json(
      { error: msg(lang, "يرجى إدخال بريد إلكتروني صحيح.", "Please enter a valid email address.") },
      400
    );
  }

  await ensureSchema(env.DB);

  const user = await env.DB.prepare("SELECT email FROM users WHERE email = ?1")
    .bind(email)
    .first();
  if (!user) {
    return json(
      {
        error: msg(
          lang,
          "هذا البريد الإلكتروني غير مسجل. يمكنك إنشاء حساب جديد أولاً.",
          "This email is not registered yet. Please create an account first."
        ),
      },
      404
    );
  }

  const otp = randomOtp();
  const otpSalt = randomHex(16);
  const otpHash = await hashOtp(otp, otpSalt);

  await env.DB.prepare(
    "INSERT INTO password_resets (email, otp_salt, otp_hash, expires_at, attempts) VALUES (?1, ?2, ?3, ?4, 0) ON CONFLICT(email) DO UPDATE SET otp_salt = ?2, otp_hash = ?3, expires_at = ?4, attempts = 0"
  )
    .bind(email, otpSalt, otpHash, Date.now() + 10 * 60 * 1000)
    .run();

  // No mail provider is configured for this deployment, so the code is only
  // echoed back when the owner explicitly enables the sandbox flag.
  const previewOtp = env.ALLOW_PREVIEW_OTP === "true" ? { previewOtp: otp } : {};

  return json({ ok: true, email, expiresInMinutes: 10, ...previewOtp });
}

async function handleResetPassword(request, env) {
  const body = await readBody(request);
  const lang = body.lang === "en" ? "en" : "ar";
  const email = normalizeEmail(body.email);
  const otp = typeof body.otp === "string" ? body.otp.trim() : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

  if (!isValidEmail(email) || !/^\d{6}$/.test(otp)) {
    return json(
      {
        error: msg(
          lang,
          "يرجى إدخال البريد الإلكتروني وكود التحقق المكون من 6 أرقام.",
          "Please enter a valid email and 6-digit OTP code."
        ),
      },
      400
    );
  }
  if (newPassword.length < 6 || newPassword.length > 128) {
    return json(
      {
        error: msg(
          lang,
          "كلمة المرور الجديدة يجب أن لا تقل عن 6 أحرف.",
          "New password must be at least 6 characters."
        ),
      },
      400
    );
  }

  await ensureSchema(env.DB);

  const challenge = await env.DB.prepare(
    "SELECT email, otp_salt, otp_hash, expires_at, attempts FROM password_resets WHERE email = ?1"
  )
    .bind(email)
    .first();

  if (!challenge) {
    return json(
      {
        error: msg(
          lang,
          "لم يتم طلب كود تحقق لهذا البريد أو انتهت صلاحيته.",
          "No active OTP request found for this email. Please request a new code."
        ),
      },
      400
    );
  }

  if (Date.now() > challenge.expires_at) {
    await env.DB.prepare("DELETE FROM password_resets WHERE email = ?1").bind(email).run();
    return json(
      {
        error: msg(
          lang,
          "انتهت صلاحية كود التحقق. يرجى طلب كود جديد.",
          "OTP code expired. Please request a new one."
        ),
      },
      400
    );
  }

  if (challenge.attempts >= 5) {
    await env.DB.prepare("DELETE FROM password_resets WHERE email = ?1").bind(email).run();
    return json(
      {
        error: msg(
          lang,
          "تم تجاوز الحد الأقصى لمحاولات التحقق. اطلب كوداً جديداً.",
          "Too many failed OTP attempts. Please request a new code."
        ),
      },
      429
    );
  }

  const submitted = await hashOtp(otp, challenge.otp_salt);
  if (submitted !== challenge.otp_hash) {
    await env.DB.prepare(
      "UPDATE password_resets SET attempts = attempts + 1 WHERE email = ?1"
    )
      .bind(email)
      .run();
    return json(
      {
        error: msg(
          lang,
          "كود التحقق غير صحيح. يرجى المحاولة مرة أخرى.",
          "Incorrect OTP code. Please try again."
        ),
      },
      401
    );
  }

  const user = await env.DB.prepare("SELECT email FROM users WHERE email = ?1")
    .bind(email)
    .first();
  if (!user) {
    return json({ error: msg(lang, "الحساب غير موجود.", "Account not found.") }, 404);
  }

  const salt = randomHex(16);
  const passwordHash = await hashPassword(newPassword, salt);
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET password_salt = ?1, password_hash = ?2 WHERE email = ?3").bind(
      salt,
      passwordHash,
      email
    ),
    env.DB.prepare("DELETE FROM password_resets WHERE email = ?1").bind(email),
  ]);

  return json({ ok: true });
}

const API_ROUTES = {
  "/api/auth/register": handleRegister,
  "/api/auth/login": handleLogin,
  "/api/auth/forgot-password": handleForgotPassword,
  "/api/auth/reset-password": handleResetPassword,
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      const handler = API_ROUTES[url.pathname];

      if (!handler) {
        return json(
          {
            error:
              "This feature needs the AI coach service, which is not enabled in this deployment.",
          },
          503
        );
      }

      if (request.method !== "POST") {
        return json({ error: "Method not allowed." }, 405);
      }

      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) {
        return json({ error: "Forbidden." }, 403);
      }

      if (!env.DB) {
        return json({ error: "Database is not configured for this deployment." }, 500);
      }

      try {
        return await handler(request, env);
      } catch (error) {
        return json({ error: `Server error: ${String(error)}` }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
