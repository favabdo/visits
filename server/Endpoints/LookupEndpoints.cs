using Microsoft.Data.SqlClient;
using SellsVisits.Api.Data;

namespace SellsVisits.Api.Endpoints;

public static class LookupEndpoints
{
    // Arabic names for the entry form come from the ERP tables.
    private static readonly Dictionary<string, string> Tables = new(StringComparer.OrdinalIgnoreCase)
    {
        ["items"] = "dbo.wh_items",
        ["cars"] = "dbo.wh_cars",
        ["drivers"] = "dbo.sh_drivers",
    };

    public static void MapLookupEndpoints(this WebApplication app)
    {
        app.MapGet("/api/lookup/{kind}", async (string kind, string? q, int? offset, int? limit, Db db) =>
        {
            if (!Tables.TryGetValue(kind, out var table))
                return Results.BadRequest(new { error = "نوع غير معروف" });

            var skip = Math.Max(0, offset ?? 0);
            var take = Math.Clamp(limit ?? 10, 1, 50);

            var term = (q ?? "").Trim();
            string? like = null, prefix = null;
            if (term.Length > 0)
            {
                var escaped = term.Replace("[", "[[]").Replace("%", "[%]").Replace("_", "[_]");
                like = $"%{escaped}%";
                prefix = $"{escaped}%";
            }

            var sql = $"""
                SELECT Name_Ar FROM (
                    SELECT DISTINCT LTRIM(RTRIM(Name_Ar)) AS Name_Ar
                    FROM {table}
                    WHERE Name_Ar IS NOT NULL AND LTRIM(RTRIM(Name_Ar)) <> ''
                      AND (@Like IS NULL OR Name_Ar LIKE @Like)
                ) x
                ORDER BY CASE WHEN @Prefix IS NULL OR Name_Ar LIKE @Prefix THEN 0 ELSE 1 END, Name_Ar
                OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY
                """;

            try
            {
                await using var conn = await db.OpenAsync();
                await using var cmd = new SqlCommand(sql, conn);
                cmd.Parameters.Add("@Like", System.Data.SqlDbType.NVarChar, 400).Value = (object?)like ?? DBNull.Value;
                cmd.Parameters.Add("@Prefix", System.Data.SqlDbType.NVarChar, 400).Value = (object?)prefix ?? DBNull.Value;
                cmd.Parameters.Add("@Offset", System.Data.SqlDbType.Int).Value = skip;
                cmd.Parameters.Add("@Limit", System.Data.SqlDbType.Int).Value = take;
                var names = new List<string>();
                await using var r = await cmd.ExecuteReaderAsync();
                while (await r.ReadAsync()) names.Add(r.GetString(0));
                return Results.Ok(names);
            }
            catch (SqlException ex) when (ex.Number == 208)
            {
                // The table is not in this database.
                return Results.Ok(Array.Empty<string>());
            }
        }).RequireAuthorization();
    }
}
