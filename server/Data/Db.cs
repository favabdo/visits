using Microsoft.Data.SqlClient;

namespace SellsVisits.Api.Data;

public class Db
{
    private readonly string _cs;

    public Db(IConfiguration config)
    {
        var raw = config.GetConnectionString("Default")
                  ?? throw new InvalidOperationException("ConnectionStrings:Default is missing");

        // Normalize the connection: the server uses an old certificate, so never
        // require certificate validation and keep encryption optional.
        var builder = new SqlConnectionStringBuilder(raw);
        builder.Encrypt = SqlConnectionEncryptOption.Optional;
        builder.TrustServerCertificate = true;
        builder.ConnectTimeout = builder.ConnectTimeout > 0 ? builder.ConnectTimeout : 30;
        _cs = builder.ConnectionString;
    }

    public async Task<SqlConnection> OpenAsync()
    {
        var conn = new SqlConnection(_cs);
        await conn.OpenAsync();
        return conn;
    }

    public async Task EnsureSchemaAsync()
    {
        const string ddl = """
            IF OBJECT_ID('dbo.SV_Users', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.SV_Users (
                    Id           INT IDENTITY(1,1) PRIMARY KEY,
                    FullName     NVARCHAR(150) NOT NULL,
                    Username     NVARCHAR(100) NOT NULL UNIQUE,
                    PasswordHash NVARCHAR(255) NOT NULL,
                    Role         NVARCHAR(20)  NOT NULL DEFAULT 'Rep',
                    IsActive     BIT           NOT NULL DEFAULT 1,
                    CreatedAt    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME()
                );
            END;

            IF OBJECT_ID('dbo.SV_Entries', 'U') IS NULL
            BEGIN
                CREATE TABLE dbo.SV_Entries (
                    Id           INT IDENTITY(1,1) PRIMARY KEY,
                    MovementDate DATE           NOT NULL,
                    CustomerName NVARCHAR(200)  NOT NULL,
                    ItemName     NVARCHAR(200)  NOT NULL,
                    Quantity     DECIMAL(18,2)  NOT NULL,
                    CarNumber    NVARCHAR(50)   NULL,
                    DriverName   NVARCHAR(150)  NULL,
                    LoadingSite  NVARCHAR(200)  NULL,
                    AgingSite    NVARCHAR(200)  NULL,
                    Notes        NVARCHAR(1000) NULL,
                    RepUserId    INT            NOT NULL REFERENCES dbo.SV_Users(Id),
                    CreatedAt    DATETIME2      NOT NULL DEFAULT SYSUTCDATETIME(),
                    UpdatedAt    DATETIME2      NULL
                );
                CREATE INDEX IX_SV_Entries_RepDate ON dbo.SV_Entries(RepUserId, MovementDate DESC);
                CREATE INDEX IX_SV_Entries_Date ON dbo.SV_Entries(MovementDate DESC);
            END;
            """;

        await using var conn = await OpenAsync();
        await using (var cmd = new SqlCommand(ddl, conn)) { await cmd.ExecuteNonQueryAsync(); }

        // Seed a default admin only when there is no admin at all.
        const string check = "SELECT COUNT(*) FROM dbo.SV_Users WHERE Role = 'Admin'";
        await using (var cmd = new SqlCommand(check, conn))
        {
            var admins = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            if (admins > 0) return;
        }

        const string seed = """
            INSERT INTO dbo.SV_Users (FullName, Username, PasswordHash, Role, IsActive)
            VALUES (@FullName, @Username, @PasswordHash, 'Admin', 1)
            """;
        await using (var cmd = new SqlCommand(seed, conn))
        {
            cmd.Parameters.AddWithValue("@FullName", "مدير النظام");
            cmd.Parameters.AddWithValue("@Username", "admin");
            cmd.Parameters.AddWithValue("@PasswordHash", BCrypt.Net.BCrypt.HashPassword("Admin@123"));
            await cmd.ExecuteNonQueryAsync();
        }
    }
}
