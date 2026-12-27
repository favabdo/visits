using System.Security.Claims;
using SellsVisits.Api.Models;
using SellsVisits.Api.Services;

namespace SellsVisits.Api.Endpoints;

public static class AuthEndpoints
{
    public static int CurrentUserId(this ClaimsPrincipal user)
    {
        var raw = user.FindFirstValue(ClaimTypes.NameIdentifier);
        return int.TryParse(raw, out var id) ? id : 0;
    }

    public static string CurrentRole(this ClaimsPrincipal user)
    {
        return user.FindFirstValue(ClaimTypes.Role) ?? "";
    }

    public static bool IsManager(this ClaimsPrincipal user)
    {
        var role = user.CurrentRole();
        return role is "Admin" or "Supervisor";
    }

    public static void MapAuthEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/auth");

        group.MapPost("/login", async (LoginRequest req, AuthService auth) =>
        {
            if (string.IsNullOrWhiteSpace(req.Username) || string.IsNullOrWhiteSpace(req.Password))
                return Results.BadRequest(new { error = "اكتب اسم المستخدم وكلمة المرور" });

            var found = await auth.FindByUsernameAsync(req.Username);
            if (found is null || !BCrypt.Net.BCrypt.Verify(req.Password, found.Value.PasswordHash))
                return Results.Json(new { error = "اسم المستخدم أو كلمة المرور غير صحيحة" }, statusCode: 401);

            var user = found.Value.User;
            if (!user.IsActive)
                return Results.Json(new { error = "هذا الحساب موقوف. تواصل مع المدير" }, statusCode: 403);

            var token = auth.CreateToken(user);
            return Results.Ok(new AuthResponse(token, user));
        });

        group.MapGet("/me", async (ClaimsPrincipal principal, AuthService auth) =>
        {
            if (principal.CurrentUserId() == 0)
                return Results.Unauthorized();
            var user = await auth.GetByIdAsync(principal.CurrentUserId());
            if (user is null || !user.IsActive)
                return Results.Unauthorized();
            return Results.Ok(user);
        }).RequireAuthorization();
    }
}
