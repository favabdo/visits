using System.Security.Claims;
using Microsoft.Data.SqlClient;
using SellsVisits.Api.Data;
using SellsVisits.Api.Models;

namespace SellsVisits.Api.Endpoints;

public static class ReportEndpoints
{
    private static SqlCommand MakeCmd(SqlConnection conn, string sql, DateOnly from, DateOnly to)
    {
        var cmd = new SqlCommand(sql, conn);
        cmd.Parameters.Add("@From", System.Data.SqlDbType.Date).Value = from.ToDateTime(TimeOnly.MinValue);
        cmd.Parameters.Add("@To", System.Data.SqlDbType.Date).Value = to.ToDateTime(TimeOnly.MinValue);
        return cmd;
    }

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

    public static void MapReportEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/reports").RequireAuthorization();

        group.MapGet("", async (ClaimsPrincipal principal, Db db, string? from, string? to) =>
        {
            if (!principal.IsManager()) return Results.Forbid();

            var today = DateOnly.FromDateTime(DateTime.Today);
            var fromDate = DateOnly.TryParse(from, out var f) ? f : today;
            var toDate = DateOnly.TryParse(to, out var t) ? t : today;
            if (toDate < fromDate) (fromDate, toDate) = (toDate, fromDate);
            if (fromDate.AddDays(366) < toDate)
                return Results.BadRequest(new { error = "أقصى فترة للتقرير 366 يوم" });

            await using var conn = await db.OpenAsync();

            // Totals
            ReportTotals totals;
            await using (var cmd = MakeCmd(conn, """
                SELECT COUNT(*), ISNULL(SUM(e.Quantity), 0),
                       COUNT(DISTINCT e.CustomerName), COUNT(DISTINCT e.RepUserId),
                       COUNT(DISTINCT e.ItemName),
                       COUNT(DISTINCT CASE WHEN e.CarNumber IS NOT NULL AND LTRIM(RTRIM(e.CarNumber)) <> '' THEN e.CarNumber END),
                       COUNT(DISTINCT CASE WHEN e.DriverName IS NOT NULL AND LTRIM(RTRIM(e.DriverName)) <> '' THEN e.DriverName END)
                FROM dbo.SV_Entries e
                WHERE e.MovementDate BETWEEN @From AND @To
                """, fromDate, toDate))
            {
                await using var r = await cmd.ExecuteReaderAsync();
                await r.ReadAsync();
                totals = new ReportTotals(
                    r.GetInt32(0), r.GetDecimal(1), r.GetInt32(2), r.GetInt32(3),
                    r.GetInt32(4), r.GetInt32(5), r.GetInt32(6));
            }

            // By day
            var byDay = new List<ReportDay>();
            await using (var cmd = MakeCmd(conn, """
                SELECT e.MovementDate, COUNT(*), ISNULL(SUM(e.Quantity), 0), COUNT(DISTINCT e.CustomerName)
                FROM dbo.SV_Entries e
                WHERE e.MovementDate BETWEEN @From AND @To
                GROUP BY e.MovementDate
                ORDER BY e.MovementDate
                """, fromDate, toDate))
            {
                await using var r = await cmd.ExecuteReaderAsync();
                while (await r.ReadAsync())
                {
                    byDay.Add(new ReportDay(
                        DateOnly.FromDateTime(r.GetDateTime(0)),
                        r.GetInt32(1), r.GetDecimal(2), r.GetInt32(3)));
                }
            }

            // Entries grouped per rep
            var entriesByRep = new Dictionary<int, List<EntryDto>>();
            await using (var cmd = MakeCmd(conn, """
                SELECT e.Id, e.MovementDate, e.CustomerName, e.ItemName, e.Quantity,
                       e.CarNumber, e.DriverName, e.LoadingSite, e.AgingSite, e.Notes,
                       e.RepUserId, u.FullName, e.CreatedAt, e.UpdatedAt
                FROM dbo.SV_Entries e
                JOIN dbo.SV_Users u ON u.Id = e.RepUserId
                WHERE e.MovementDate BETWEEN @From AND @To
                ORDER BY u.FullName, e.MovementDate, e.Id
                """, fromDate, toDate))
            {
                await using var r = await cmd.ExecuteReaderAsync();
                while (await r.ReadAsync())
                {
                    var entry = ReadEntry(r);
                    if (!entriesByRep.TryGetValue(entry.RepUserId, out var list))
                    {
                        list = new List<EntryDto>();
                        entriesByRep[entry.RepUserId] = list;
                    }
                    list.Add(entry);
                }
            }

            // Reps with entries + active reps with zero entries
            var byRep = new List<ReportRep>();
            var usedReps = new HashSet<int>();
            await using (var cmd = MakeCmd(conn, """
                SELECT u.Id, u.FullName,
                       COUNT(e.Id),
                       ISNULL(SUM(e.Quantity), 0),
                       COUNT(DISTINCT e.CustomerName)
                FROM dbo.SV_Users u
                LEFT JOIN dbo.SV_Entries e
                  ON e.RepUserId = u.Id AND e.MovementDate BETWEEN @From AND @To
                WHERE (u.Role = 'Rep' AND u.IsActive = 1) OR e.Id IS NOT NULL
                GROUP BY u.Id, u.FullName
                ORDER BY ISNULL(SUM(e.Quantity), 0) DESC, u.FullName
                """, fromDate, toDate))
            {
                await using var r = await cmd.ExecuteReaderAsync();
                while (await r.ReadAsync())
                {
                    var repId = r.GetInt32(0);
                    usedReps.Add(repId);
                    entriesByRep.TryGetValue(repId, out var list);
                    byRep.Add(new ReportRep(
                        repId, r.GetString(1), r.GetInt32(2), r.GetDecimal(3), r.GetInt32(4),
                        list ?? new List<EntryDto>()));
                }
            }
            // Safety: any rep that has entries but was not in the list above.
            foreach (var (repId, list) in entriesByRep)
            {
                if (usedReps.Contains(repId) || list.Count == 0) continue;
                byRep.Add(new ReportRep(
                    repId, list[0].RepName,
                    list.Count, list.Sum(x => x.Quantity),
                    list.Select(x => x.CustomerName).Distinct().Count(),
                    list));
            }

            async Task<List<ReportBreakdown>> Breakdown(string column)
            {
                var list = new List<ReportBreakdown>();
                var sql = $"""
                    SELECT e.{column} AS Name, COUNT(*), ISNULL(SUM(e.Quantity), 0)
                    FROM dbo.SV_Entries e
                    WHERE e.MovementDate BETWEEN @From AND @To
                      AND e.{column} IS NOT NULL AND LTRIM(RTRIM(e.{column})) <> ''
                    GROUP BY e.{column}
                    ORDER BY ISNULL(SUM(e.Quantity), 0) DESC, e.{column}
                    """;
                await using var cmd = MakeCmd(conn, sql, fromDate, toDate);
                await using var r = await cmd.ExecuteReaderAsync();
                while (await r.ReadAsync())
                {
                    list.Add(new ReportBreakdown(r.GetString(0), r.GetInt32(1), r.GetDecimal(2)));
                }
                return list;
            }

            var byItem = await Breakdown("ItemName");
            var byCustomer = await Breakdown("CustomerName");
            var byCar = await Breakdown("CarNumber");
            var byDriver = await Breakdown("DriverName");

            return Results.Ok(new ReportResponse(
                fromDate, toDate, totals, byDay, byRep,
                byItem, byCustomer, byCar, byDriver));
        });
    }
}
