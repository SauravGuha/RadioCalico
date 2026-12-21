namespace RadioCalico.Web.Models;

// Sample entity to prove the EF Core + SQLite pipeline end to end.
// Replace or extend with your real domain models.
public class ContactMessage
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public required string Email { get; set; }
    public required string Message { get; set; }
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
}

public record ContactRequest(string? Name, string? Email, string? Message);
