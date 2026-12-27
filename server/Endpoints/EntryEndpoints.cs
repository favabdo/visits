using System.Security.Claims;
using Microsoft.Data.SqlClient;
using SellsVisits.Api.Data;
using SellsVisits.Api.Models;
using SellsVisits.Api.Services;

namespace SellsVisits.Api.Endpoints;

public static class EntryEndpoints
{
    private const string SelectColumns = """
        e.Id, e.MovementDate, e.CustomerName, e.ItemName, e.Quantity,
        e.CarNumber, e.DriverName, e.LoadingSite, e.AgingSite, e.Notes,
        e.RepUserId, u.FullName AS RepName, e.CreatedAt, e.UpdatedAt
        """;

    private static EntryDto ReadEntry(SqlDataReader r) => new(
        r.GetInt32(0),
        DateOnly.FromDateTime(r.GetDateTime(1)),
        r.GetString(2),
        r.GetString(3),
        r.GetDecimal(4),
        r.IsDBNull(5) ? null : r.GetString(5),
        r.IsDBNull(6) ? null : r.GetString(6),
        r.IsDBNull(7) ? null : r.GetString(7),
        r.IsDBNull(8) ? null : r.GetString(8),
        r.IsDBNull(9) ? null : r.GetString(9),
        r.GetInt32(10),
        r.GetString(11),
        r.GetDateTime(12),
        r.IsDBNull(13) ? null : r.GetDateTime(13));

    private static (bool Ok, string? Error, string Customer, string Item, decimal Qty, string? Car, string? Driver, string? Loading, string? Aging, string? Notes) Validate(EntryUpsertRequest req)
    {
        var customer = req.CustomerName?.Trim() ?? "";
        var item = req.ItemName?.Trim() ?? "";
        if (req.MovementDate is null) return (false, "تاريخ الحركة مطلوب", "", "", 0, null, null, null, null, null);
        if (customer.Length == 0) return (false, "اسم العميل مطلوب", "", "", 0, null, null, null, null, null);
        if (customer.Length > 200) return (false, "اسم العميل أطول من الحد", "", "", 0, null, null, null, null, null);
        if (item.Length == 0) return (false, "اسم الصنف مطلوب", "", "", 0, null, null, null, null, null);
        if (item.Length > 200) return (false, "اسم الصنف أطول من الحد", "", "", 0, null, null, null, null, null);
        if (req.Quantity is null || req.Quantity <= 0) return (false, "الكمية لازم تكون أكبر من صفر", "", "", 0, null, null, null, null, null);
        if (req.MovementDate.Value > DateOnly.FromDateTime(DateTime.Today.AddDays(1)))
            return (false, "تاريخ الحركة لا يمكن أن يكون في المستقبل", "", "", 0, null, null, null, null, null);

        static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

        var car = Clean(req.CarNumber);
        var driver = Clean(req.DriverName);
        var loading = Clean(req.LoadingSite);
        var aging = Clean(req.AgingSite);
        var notes = Clean(req.Notes);
        if (notes is { Length: > 1000 }) return (false, "الملاحظات أطول من الحد", "", "", 0, null, null, null, null, null);

        return (true, null, customer, item, req.Quantity.Value, car, driver, loading, aging, notes);
    }

    public static void MapEntryEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/entries").RequireAuthorization();

        group.MapGet("", async (
            HttpContext ctx, Db db,
            int? repId, string? from, string? to, string? search,
            int? page, int? pageSize) =>
        {
            var principal = ctx.User;
            var me = principal.CurrentUserId();
            var isManager = principal.IsManager();

            int? effectiveRep = isManager ? repId : me;
            DateOnly? fromDate = DateOnly.TryParse(from, out var f) ? f : null;
            DateOnly? toDate = DateOnly.TryParse(to, out var t) ? t : null;
            var term = search?.Trim();
            var like = term is { Length: > 0 } ? $"%{term}%" : null;
            var p = Math.Max(1, page ?? 1);
            var size = Math.Clamp(pageSize ?? 20, 1, 100);
            var offset = (p - 1) * size;

            const string where = """
                WHERE (@RepId IS NULL OR e.RepUserId = @RepId)
                  AND (@FromDate IS NULL OR e.MovementDate >= @FromDate)
                  AND (@ToDate IS NULL OR e.MovementDate <= @ToDate)
                  AND (@Like IS NULL
                       OR e.CustomerName LIKE @Like
                       OR e.ItemName LIKE @Like
                       OR e.CarNumber LIKE @Like
                       OR e.DriverName LIKE @Like
                       OR e.LoadingSite LIKE @Like
                       OR e.AgingSite LIKE @Like
                       OR e.Notes LIKE @Like)
                """;

            await using var conn = await db.OpenAsync();

            void AddFilters(SqlCommand cmd)
            {
                cmd.Parameters.Add("@RepId", System.Data.SqlDbType.Int).Value = (object?)effectiveRep ?? DBNull.Value;
                cmd.Parameters.Add("@FromDate", System.Data.SqlDbType.Date).Value = (object?)fromDate?.ToDateTime(TimeOnly.MinValue) ?? DBNull.Value;
                cmd.Parameters.Add("@ToDate", System.Data.SqlDbType.Date).Value = (object?)toDate?.ToDateTime(TimeOnly.MinValue) ?? DBNull.Value;
                cmd.Parameters.Add("@Like", System.Data.SqlDbType.NVarChar, 500).Value = (object?)like ?? DBNull.Value;
            }

            // Summary over all rows matching the filter (not only the current page).
            EntrySummary summary;
            await using (var sumCmd = new SqlCommand($"""
                SELECT COUNT(*), ISNULL(SUM(e.Quantity), 0),
                       COUNT(DISTINCT e.CustomerName), COUNT(DISTINCT e.RepUserId)
                FROM dbo.SV_Entries e
                {where}
                """, conn))
            {
                AddFilters(sumCmd);
                await using var r = await sumCmd.ExecuteReaderAsync();
                await r.ReadAsync();
                summary = new EntrySummary(r.GetInt32(0), r.GetDecimal(1), r.GetInt32(2), r.GetInt32(3));
            }

            var items = new List<EntryDto>();
            await using (var cmd = new SqlCommand($"""
                SELECT {SelectColumns}
                FROM dbo.SV_Entries e
                JOIN dbo.SV_Users u ON u.Id = e.RepUserId
                {where}
                ORDER BY e.MovementDate DESC, e.Id DESC
                OFFSET @Offset ROWS FETCH NEXT @PageSize ROWS ONLY
                """, conn))
            {
                AddFilters(cmd);
                cmd.Parameters.Add("@Offset", System.Data.SqlDbType.Int).Value = offset;
                cmd.Parameters.Add("@PageSize", System.Data.SqlDbType.Int).Value = size;
                await using var r = await cmd.ExecuteReaderAsync();
                while (await r.ReadAsync()) items.Add(ReadEntry(r));
            }

            return Results.Ok(new EntriesResponse(items, summary.Count, p, size, summary));
        });

        group.MapGet("/{id:int}", async (int id, HttpContext ctx, Db db) =>
        {
            await using var conn = await db.OpenAsync();
            await using var cmd = new SqlCommand($"""
                SELECT {SelectColumns}
                FROM dbo.SV_Entries e
                JOIN dbo.SV_Users u ON u.Id = e.RepUserId
                WHERE e.Id = @Id
                """, conn);
            cmd.Parameters.AddWithValue("@Id", id);
            await using var r = await cmd.ExecuteReaderAsync();
            if (!await r.ReadAsync()) return Results.NotFound(new { error = "الحركة غير موجودة" });
            var entry = ReadEntry(r);
            var principal = ctx.User;
            if (!principal.IsManager() && entry.RepUserId != principal.CurrentUserId())
                return Results.Forbid();
            return Results.Ok(entry);
        });

        group.MapPost("", async (EntryUpsertRequest req, HttpContext ctx, Db db, AuthService auth) =>
        {
            var problem = Validate(req);
            if (!problem.Ok) return Results.BadRequest(new { error = problem.Error });

            var principal = ctx.User;
            var me = principal.CurrentUserId();
            int repId;
            if (req.RepUserId is not null && principal.IsManager())
            {
                var target = await auth.GetByIdAsync(req.RepUserId.Value);
                if (target is null) return Results.BadRequest(new { error = "المندوب غير موجود" });
                repId = target.Id;
            }
            else
            {
                repId = me;
            }

            const string sql = """
                INSERT INTO dbo.SV_Entries
                    (MovementDate, CustomerName, ItemName, Quantity, CarNumber, DriverName, LoadingSite, AgingSite, Notes, RepUserId)
                OUTPUT INSERTED.Id
                VALUES (@MovementDate, @CustomerName, @ItemName, @Quantity, @CarNumber, @DriverName, @LoadingSite, @AgingSite, @Notes, @RepUserId)
                """;
            await using var conn = await db.OpenAsync();
            int newId;
            await using (var cmd = new SqlCommand(sql, conn))
            {
                cmd.Parameters.Add("@MovementDate", System.Data.SqlDbType.Date).Value = req.MovementDate!.Value.ToDateTime(TimeOnly.MinValue);
                cmd.Parameters.Add("@CustomerName", System.Data.SqlDbType.NVarChar, 200).Value = problem.Customer;
                cmd.Parameters.Add("@ItemName", System.Data.SqlDbType.NVarChar, 200).Value = problem.Item;
                cmd.Parameters.Add("@Quantity", System.Data.SqlDbType.Decimal).Value = problem.Qty;
                cmd.Parameters.Add("@CarNumber", System.Data.SqlDbType.NVarChar, 50).Value = (object?)problem.Car ?? DBNull.Value;
                cmd.Parameters.Add("@DriverName", System.Data.SqlDbType.NVarChar, 150).Value = (object?)problem.Driver ?? DBNull.Value;
                cmd.Parameters.Add("@LoadingSite", System.Data.SqlDbType.NVarChar, 200).Value = (object?)problem.Loading ?? DBNull.Value;
                cmd.Parameters.Add("@AgingSite", System.Data.SqlDbType.NVarChar, 200).Value = (object?)problem.Aging ?? DBNull.Value;
                cmd.Parameters.Add("@Notes", System.Data.SqlDbType.NVarChar, 1000).Value = (object?)problem.Notes ?? DBNull.Value;
                cmd.Parameters.Add("@RepUserId", System.Data.SqlDbType.Int).Value = repId;
                newId = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            }

            await using var readCmd = new SqlCommand($"""
                SELECT {SelectColumns}
                FROM dbo.SV_Entries e
                JOIN dbo.SV_Users u ON u.Id = e.RepUserId
                WHERE e.Id = @Id
                """, conn);
            readCmd.Parameters.AddWithValue("@Id", newId);
            await using var rr = await readCmd.ExecuteReaderAsync();
            await rr.ReadAsync();
            return Results.Created($"/api/entries/{newId}", ReadEntry(rr));
        });

        group.MapPut("/{id:int}", async (int id, EntryUpsertRequest req, HttpContext ctx, Db db) =>
        {
            var problem = Validate(req);
            if (!problem.Ok) return Results.BadRequest(new { error = problem.Error });

            var principal = ctx.User;
            var isManager = principal.IsManager();

            await using var conn = await db.OpenAsync();
            int ownerId;
            await using (var ownerCmd = new SqlCommand("SELECT RepUserId FROM dbo.SV_Entries WHERE Id = @Id", conn))
            {
                ownerCmd.Parameters.AddWithValue("@Id", id);
                var scalar = await ownerCmd.ExecuteScalarAsync();
                if (scalar is null) return Results.NotFound(new { error = "الحركة غير موجودة" });
                ownerId = Convert.ToInt32(scalar);
            }
            if (!isManager && ownerId != principal.CurrentUserId())
                return Results.Forbid();

            var newRep = ownerId;
            if (isManager && req.RepUserId is not null && req.RepUserId.Value != ownerId)
            {
                var exists = false;
                await using (var u = new SqlCommand("SELECT COUNT(*) FROM dbo.SV_Users WHERE Id = @Id", conn))
                {
                    u.Parameters.AddWithValue("@Id", req.RepUserId.Value);
                    exists = Convert.ToInt32(await u.ExecuteScalarAsync()) > 0;
                }
                if (!exists) return Results.BadRequest(new { error = "المندوب غير موجود" });
                newRep = req.RepUserId.Value;
            }

            await using (var cmd = new SqlCommand("""
                UPDATE dbo.SV_Entries
                SET MovementDate = @MovementDate,
                    CustomerName = @CustomerName,
                    ItemName = @ItemName,
                    Quantity = @Quantity,
                    CarNumber = @CarNumber,
                    DriverName = @DriverName,
                    LoadingSite = @LoadingSite,
                    AgingSite = @AgingSite,
                    Notes = @Notes,
                    RepUserId = @RepUserId,
                    UpdatedAt = SYSUTCDATETIME()
                WHERE Id = @Id
                """, conn))
            {
                cmd.Parameters.AddWithValue("@Id", id);
                cmd.Parameters.Add("@MovementDate", System.Data.SqlDbType.Date).Value = req.MovementDate!.Value.ToDateTime(TimeOnly.MinValue);
                cmd.Parameters.Add("@CustomerName", System.Data.SqlDbType.NVarChar, 200).Value = problem.Customer;
                cmd.Parameters.Add("@ItemName", System.Data.SqlDbType.NVarChar, 200).Value = problem.Item;
                cmd.Parameters.Add("@Quantity", System.Data.SqlDbType.Decimal).Value = problem.Qty;
                cmd.Parameters.Add("@CarNumber", System.Data.SqlDbType.NVarChar, 50).Value = (object?)problem.Car ?? DBNull.Value;
                cmd.Parameters.Add("@DriverName", System.Data.SqlDbType.NVarChar, 150).Value = (object?)problem.Driver ?? DBNull.Value;
                cmd.Parameters.Add("@LoadingSite", System.Data.SqlDbType.NVarChar, 200).Value = (object?)problem.Loading ?? DBNull.Value;
                cmd.Parameters.Add("@AgingSite", System.Data.SqlDbType.NVarChar, 200).Value = (object?)problem.Aging ?? DBNull.Value;
                cmd.Parameters.Add("@Notes", System.Data.SqlDbType.NVarChar, 1000).Value = (object?)problem.Notes ?? DBNull.Value;
                cmd.Parameters.Add("@RepUserId", System.Data.SqlDbType.Int).Value = newRep;
                await cmd.ExecuteNonQueryAsync();
            }

            await using var readCmd = new SqlCommand($"""
                SELECT {SelectColumns}
                FROM dbo.SV_Entries e
                JOIN dbo.SV_Users u ON u.Id = e.RepUserId
                WHERE e.Id = @Id
                """, conn);
            readCmd.Parameters.AddWithValue("@Id", id);
            await using var rr = await readCmd.ExecuteReaderAsync();
            await rr.ReadAsync();
            return Results.Ok(ReadEntry(rr));
        });

        group.MapDelete("/{id:int}", async (int id, HttpContext ctx, Db db) =>
        {
            var principal = ctx.User;
            var isManager = principal.IsManager();

            await using var conn = await db.OpenAsync();
            int ownerId;
            await using (var ownerCmd = new SqlCommand("SELECT RepUserId FROM dbo.SV_Entries WHERE Id = @Id", conn))
            {
                ownerCmd.Parameters.AddWithValue("@Id", id);
                var scalar = await ownerCmd.ExecuteScalarAsync();
                if (scalar is null) return Results.NotFound(new { error = "الحركة غير موجودة" });
                ownerId = Convert.ToInt32(scalar);
            }
            if (!isManager && ownerId != principal.CurrentUserId())
                return Results.Forbid();

            await using (var cmd = new SqlCommand("DELETE FROM dbo.SV_Entries WHERE Id = @Id", conn))
            {
                cmd.Parameters.AddWithValue("@Id", id);
                await cmd.ExecuteNonQueryAsync();
            }
            return Results.Ok(new { deleted = true });
        });
    }
}
