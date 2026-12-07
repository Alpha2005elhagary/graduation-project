using System.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Ma3ak.Web.Models;

namespace Ma3ak.Web.Controllers;

public class HomeController : Controller
{
    /// <summary>The React app is the product, so the site root opens it.</summary>
    public IActionResult Index()
    {
        return Redirect("/app/");
    }

    public IActionResult Privacy()
    {
        return View();
    }

    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult Error()
    {
        return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
    }
}
