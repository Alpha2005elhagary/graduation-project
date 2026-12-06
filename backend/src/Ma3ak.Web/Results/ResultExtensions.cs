using Ma3ak.Application.Common;
using Microsoft.AspNetCore.Mvc;

namespace Ma3ak.Web.Results;

/// <summary>تحويل موحّد لـ Result إلى استجابة HTTP (مصدر واحد لمعالجة الأخطاء).</summary>
public static class ResultExtensions
{
    public static IActionResult ToActionResult(this Result result) =>
        result.IsSuccess
            ? new NoContentResult()
            : ToProblem(result.Error!);

    public static IActionResult ToActionResult<T>(this Result<T> result) =>
        result.IsSuccess
            ? new OkObjectResult(result.Value)
            : ToProblem(result.Error!);

    private static IActionResult ToProblem(Error error)
    {
        var status = error.Code.EndsWith(".not_found", StringComparison.Ordinal)
            ? StatusCodes.Status404NotFound
            : StatusCodes.Status400BadRequest;

        return new ObjectResult(new
        {
            error = error.Code,
            message = error.Message,
        })
        {
            StatusCode = status,
        };
    }
}
