namespace SellsVisits.Api.Models;

public record LoginRequest(string Username, string Password);

public record UserDto(int Id, string FullName, string Username, string Role, bool IsActive, DateTime CreatedAt);

public record AuthResponse(string Token, UserDto User);

public record CreateUserRequest(string FullName, string Username, string Password, string Role, bool? IsActive);

public record UpdateUserRequest(string? FullName, string? Username, string? Password, string? Role, bool? IsActive);

public record EntryUpsertRequest(
    DateOnly? MovementDate,
    string? CustomerName,
    string? ItemName,
    decimal? Quantity,
    string? CarNumber,
    string? DriverName,
    string? LoadingSite,
    string? AgingSite,
    string? Notes,
    int? RepUserId);

public record EntryDto(
    int Id,
    DateOnly MovementDate,
    string CustomerName,
    string ItemName,
    decimal Quantity,
    string? CarNumber,
    string? DriverName,
    string? LoadingSite,
    string? AgingSite,
    string? Notes,
    int RepUserId,
    string RepName,
    DateTime CreatedAt,
    DateTime? UpdatedAt);

public record EntrySummary(int Count, decimal TotalQuantity, int Customers, int Reps);

public record EntriesResponse(
    List<EntryDto> Items,
    int Total,
    int Page,
    int PageSize,
    EntrySummary Summary);
