using System.Security.Claims;
using Microsoft.Data.SqlClient;
using SellsVisits.Api.Data;
using SellsVisits.Api.Models;
using SellsVisits.Api.Services;

namespace SellsVisits.Api.Endpoints;

public static class UserEndpoints
{
    public static void MapUserEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/users").RequireAuthorization();

        // List of field reps for the dashboard filter (supervisor/admin only).
        group.MapGet("/reps", async (ClaimsPrincipal principal, Db db) =>
        {
            if (!principal.IsManager()) return Results.Forbid();
            const string sql = """
                SELECT Id, FullName, Username, Role, IsActive, CreatedAt
                FROM dbo.SV_Users
                WHERE Role <> 'Admin'
                ORDER BY FullName
                """;
            var list = new List<UserDto>();
            await using var conn = await db.OpenAsync();
            await using var cmd = new SqlCommand(sql, conn);
            await using var r = await cmd.ExecuteReaderAsync();
            while (await r.ReadAsync())
            {
                list.Add(new UserDto(
                    r.GetInt32(0), r.GetString(1), r.GetString(2), r.GetString(3),
                    r.GetBoolean(4), r.GetDateTime(5)));
            }
            return Results.Ok(list);
        });

        // All users plus per-user entry counts (admin only).
        group.MapGet("", async (ClaimsPrincipal principal, Db db) =>
        {
            if (principal.CurrentRole() != "Admin") return Results.Forbid();
            const string sql = """
                SELECT u.Id, u.FullName, u.Username, u.Role, u.IsActive, u.CreatedAt,
                       (SELECT COUNT(*) FROM dbo.SV_Entries e WHERE e.RepUserId = u.Id) AS EntriesCount
                FROM dbo.SV_Users u
                ORDER BY CASE u.Role WHEN 'Admin' THEN 0 WHEN 'Supervisor' THEN 1 ELSE 2 END, u.FullName
                """;
            var list = new List<object>();
            await using var conn = await db.OpenAsync();
            await using var cmd = new SqlCommand(sql, conn);
            await using var r = await cmd.ExecuteReaderAsync();
            while (await r.ReadAsync())
            {
                list.Add(new
                {
                    id = r.GetInt32(0),
                    fullName = r.GetString(1),
                    username = r.GetString(2),
                    role = r.GetString(3),
                    isActive = r.GetBoolean(4),
                    createdAt = r.GetDateTime(5),
                    entriesCount = r.GetInt32(6)
                });
            }
            return Results.Ok(list);
        });

        group.MapPost("", async (CreateUserRequest req, ClaimsPrincipal principal, Db db, AuthService auth) =>
        {
            if (principal.CurrentRole() != "Admin") return Results.Forbid();

            var fullName = req.FullName?.Trim() ?? "";
            var username = req.Username?.Trim() ?? "";
            var password = req.Password ?? "";
            var role = AuthService.NormalizeRole(req.Role);

            if (fullName.Length == 0) return Results.BadRequest(new { error = "اكتب الاسم الكامل" });
            if (username.Length < 3) return Results.BadRequest(new { error = "اسم المستخدم لازم 3 حروف على الأقل" });
            if (password.Length < 6) return Results.BadRequest(new { error = "كلمة المرور لازم 6 أحرف على الأقل" });
            if (role.Length == 0) return Results.BadRequest(new { error = "اختر صلاحية صحيحة" });

            const string sql = """
                INSERT INTO dbo.SV_Users (FullName, Username, PasswordHash, Role, IsActive)
                OUTPUT INSERTED.Id, INSERTED.FullName, INSERTED.Username, INSERTED.Role, INSERTED.IsActive, INSERTED.CreatedAt
                VALUES (@FullName, @Username, @PasswordHash, @Role, @IsActive)
                """;
            try
            {
                await using var conn = await db.OpenAsync();
                await using var cmd = new SqlCommand(sql, conn);
                cmd.Parameters.AddWithValue("@FullName", fullName);
                cmd.Parameters.AddWithValue("@Username", username);
                cmd.Parameters.AddWithValue("@PasswordHash", BCrypt.Net.BCrypt.HashPassword(password));
                cmd.Parameters.AddWithValue("@Role", role);
                cmd.Parameters.AddWithValue("@IsActive", req.IsActive ?? true);
                await using var r = await cmd.ExecuteReaderAsync();
                await r.ReadAsync();
                var created = new UserDto(
                    r.GetInt32(0), r.GetString(1), r.GetString(2), r.GetString(3),
                    r.GetBoolean(4), r.GetDateTime(5));
                return Results.Created($"/api/users/{created.Id}", created);
            }
            catch (SqlException ex) when (ex.Number is 2627 or 2601)
            {
                return Results.BadRequest(new { error = "اسم المستخدم مستخدم بالفعل" });
            }
        });

        group.MapPut("/{id:int}", async (int id, UpdateUserRequest req, ClaimsPrincipal principal, Db db, AuthService auth) =>
        {
            if (principal.CurrentRole() != "Admin") return Results.Forbid();

            var current = await auth.GetByIdAsync(id);
            if (current is null) return Results.NotFound(new { error = "المستخدم غير موجود" });

            var fullName = string.IsNullOrWhiteSpace(req.FullName) ? current.FullName : req.FullName.Trim();
            var username = string.IsNullOrWhiteSpace(req.Username) ? current.Username : req.Username.Trim();
            var role = string.IsNullOrWhiteSpace(req.Role) ? current.Role : AuthService.NormalizeRole(req.Role);
            var isActive = req.IsActive ?? current.IsActive;

            if (username.Length < 3) return Results.BadRequest(new { error = "اسم المستخدم لازم 3 حروف على الأقل" });
            if (role.Length == 0) return Results.BadRequest(new { error = "اختر صلاحية صحيحة" });

            // Do not let the admin lock themselves out.
            if (id == principal.CurrentUserId() && (role != "Admin" || !isActive))
                return Results.BadRequest(new { error = "لا يمكن إيقاف حسابك أو تغيير صلاحيتك" });

            if (!string.IsNullOrWhiteSpace(req.Password) && req.Password.Length < 6)
                return Results.BadRequest(new { error = "كلمة المرور لازم 6 أحرف على الأقل" });

            const string sql = """
                UPDATE dbo.SV_Users
                SET FullName = @FullName,
                    Username = @Username,
                    Role = @Role,
                    IsActive = @IsActive,
                    PasswordHash = CASE WHEN @PasswordHash IS NULL THEN PasswordHash ELSE @PasswordHash END
                WHERE Id = @Id
                """;
            try
            {
                await using var conn = await db.OpenAsync();
                await using var cmd = new SqlCommand(sql, conn);
                cmd.Parameters.AddWithValue("@Id", id);
                cmd.Parameters.AddWithValue("@FullName", fullName);
                cmd.Parameters.AddWithValue("@Username", username);
                cmd.Parameters.AddWithValue("@Role", role);
                cmd.Parameters.AddWithValue("@IsActive", isActive);
                cmd.Parameters.AddWithValue("@PasswordHash",
                    string.IsNullOrWhiteSpace(req.Password) ? DBNull.Value : BCrypt.Net.BCrypt.HashPassword(req.Password));
                await cmd.ExecuteNonQueryAsync();
            }
            catch (SqlException ex) when (ex.Number is 2627 or 2601)
            {
                return Results.BadRequest(new { error = "اسم المستخدم مستخدم بالفعل" });
            }

            return Results.Ok(await auth.GetByIdAsync(id));
        });

        group.MapDelete("/{id:int}", async (int id, ClaimsPrincipal principal, Db db) =>
        {
            if (principal.CurrentRole() != "Admin") return Results.Forbid();
            if (id == principal.CurrentUserId())
                return Results.BadRequest(new { error = "لا يمكن حذف حسابك" });

            await using var conn = await db.OpenAsync();
            await using (var count = new SqlCommand("SELECT COUNT(*) FROM dbo.SV_Entries WHERE RepUserId = @Id", conn))
            {
                count.Parameters.AddWithValue("@Id", id);
                var entries = Convert.ToInt32(await count.ExecuteScalarAsync());
                if (entries > 0)
                    return Results.BadRequest(new { error = "المستخدم لديه حركات مسجلة. أوقف الحساب بدل الحذف" });
            }
            await using (var cmd = new SqlCommand("DELETE FROM dbo.SV_Users WHERE Id = @Id", conn))
            {
                cmd.Parameters.AddWithValue("@Id", id);
                var affected = await cmd.ExecuteNonQueryAsync();
                if (affected == 0) return Results.NotFound(new { error = "المستخدم غير موجود" });
            }
            return Results.Ok(new { deleted = true });
        });
    }
}
