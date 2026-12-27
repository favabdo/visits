using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.Data.SqlClient;
using Microsoft.IdentityModel.Tokens;
using SellsVisits.Api.Data;
using SellsVisits.Api.Models;

namespace SellsVisits.Api.Services;

public class AuthService
{
    private readonly Db _db;
    private readonly IConfiguration _config;

    public AuthService(Db db, IConfiguration config)
    {
        _db = db;
        _config = config;
    }

    public static string NormalizeRole(string? role)
    {
        return role?.Trim().ToLowerInvariant() switch
        {
            "admin" => "Admin",
            "supervisor" => "Supervisor",
            "rep" => "Rep",
            _ => ""
        };
    }

    public async Task<(UserDto User, string PasswordHash)?> FindByUsernameAsync(string username)
    {
        const string sql = """
            SELECT Id, FullName, Username, PasswordHash, Role, IsActive, CreatedAt
            FROM dbo.SV_Users
            WHERE Username = @Username
            """;
        await using var conn = await _db.OpenAsync();
        await using var cmd = new SqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("@Username", username.Trim());
        await using var r = await cmd.ExecuteReaderAsync();
        if (!await r.ReadAsync()) return null;

        var dto = new UserDto(
            r.GetInt32(0),
            r.GetString(1),
            r.GetString(2),
            r.GetString(4),
            r.GetBoolean(5),
            r.GetDateTime(6));
        return (dto, r.GetString(3));
    }

    public async Task<UserDto?> GetByIdAsync(int id)
    {
        const string sql = "SELECT Id, FullName, Username, Role, IsActive, CreatedAt FROM dbo.SV_Users WHERE Id = @Id";
        await using var conn = await _db.OpenAsync();
        await using var cmd = new SqlCommand(sql, conn);
        cmd.Parameters.AddWithValue("@Id", id);
        await using var r = await cmd.ExecuteReaderAsync();
        if (!await r.ReadAsync()) return null;
        return new UserDto(
            r.GetInt32(0),
            r.GetString(1),
            r.GetString(2),
            r.GetString(3),
            r.GetBoolean(4),
            r.GetDateTime(5));
    }

    public string CreateToken(UserDto user)
    {
        var key = _config["Jwt:Key"] ?? throw new InvalidOperationException("Jwt:Key is missing");
        var issuer = _config["Jwt:Issuer"] ?? "SellsVisits";
        var audience = _config["Jwt:Audience"] ?? "SellsVisits";
        var hours = int.TryParse(_config["Jwt:ExpiryHours"], out var h) ? h : 12;

        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Name, user.Username),
            new Claim("fullName", user.FullName),
            new Claim(ClaimTypes.Role, user.Role)
        };

        var creds = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)),
            SecurityAlgorithms.HmacSha256);

        var token = new JwtSecurityToken(
            issuer: issuer,
            audience: audience,
            claims: claims,
            expires: DateTime.UtcNow.AddHours(hours),
            signingCredentials: creds);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
