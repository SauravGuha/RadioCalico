using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using RadioCalico.Web.Data;
using RadioCalico.Web.Models;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("Default")
    ?? "Data Source=App_Data/radiocalico.db";

// SQLite will not create missing folders, so make sure the database directory exists.
var dbDirectory = Path.GetDirectoryName(
    Path.GetFullPath(new SqliteConnectionStringBuilder(connectionString).DataSource));
if (!string.IsNullOrEmpty(dbDirectory))
{
    Directory.CreateDirectory(dbDirectory);
}

builder.Services.AddDbContext<AppDbContext>(options => options.UseSqlite(connectionString));

var app = builder.Build();

// Apply pending EF Core migrations on startup (fine for dev and single-node SQLite).
using (var scope = app.Services.CreateScope())
{
    scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.Migrate();
}

app.UseDefaultFiles();   // serves wwwroot/index.html at "/"
app.UseStaticFiles();    // serves everything in wwwroot

app.MapGet("/api/health", async (AppDbContext db) =>
{
    var canConnect = await db.Database.CanConnectAsync();
    return canConnect
        ? Results.Ok(new { status = "healthy", database = "sqlite" })
        : Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
});

app.MapPost("/api/contact", async (ContactRequest request, AppDbContext db) =>
{
    var errors = new List<string>();

    var name = request.Name?.Trim() ?? string.Empty;
    var email = request.Email?.Trim() ?? string.Empty;
    var message = request.Message?.Trim() ?? string.Empty;

    if (name.Length is 0 or > 200) errors.Add("name is required (max 200 characters)");
    if (email.Length is 0 or > 320 || !email.Contains('@')) errors.Add("a valid email is required (max 320 characters)");
    if (message.Length is 0 or > 4000) errors.Add("message is required (max 4000 characters)");

    if (errors.Count > 0)
    {
        return Results.BadRequest(new { errors });
    }

    var entity = new ContactMessage { Name = name, Email = email, Message = message };
    db.ContactMessages.Add(entity);
    await db.SaveChangesAsync();

    return Results.Ok(new { entity.Id });
});

// Song votes. Totals are public; "mine" is the caller's own vote (0 if none).
app.MapGet("/api/votes", async (string? track, string? voter, AppDbContext db) =>
{
    if (!IsValidTrack(track) || !IsValidVoter(voter))
    {
        return Results.BadRequest(new { error = "track and voter are required" });
    }
    return Results.Ok(await VoteSummary(db, track!, voter!));
});

app.MapPost("/api/votes", async (VoteRequest request, AppDbContext db) =>
{
    if (!IsValidTrack(request.Track) || !IsValidVoter(request.Voter))
    {
        return Results.BadRequest(new { error = "track and voter are required" });
    }
    if (request.Value is not (1 or -1 or 0))
    {
        return Results.BadRequest(new { error = "value must be 1, -1 or 0" });
    }

    var track = request.Track!;
    var voter = request.Voter!;
    var existing = await db.SongVotes
        .FirstOrDefaultAsync(v => v.TrackKey == track && v.VoterId == voter);

    if (request.Value == 0)
    {
        if (existing is not null) db.SongVotes.Remove(existing);
    }
    else if (existing is null)
    {
        db.SongVotes.Add(new SongVote
        {
            TrackKey = track,
            VoterId = voter,
            Value = (short)request.Value!.Value
        });
    }
    else
    {
        existing.Value = (short)request.Value!.Value;
        existing.UpdatedUtc = DateTime.UtcNow;
    }

    await db.SaveChangesAsync();
    return Results.Ok(await VoteSummary(db, track, voter));
});

app.Run();

static bool IsValidTrack(string? track) =>
    !string.IsNullOrWhiteSpace(track) && track.Length <= 300;

static bool IsValidVoter(string? voter) =>
    voter is { Length: >= 8 and <= 64 } && voter.All(c => char.IsLetterOrDigit(c) || c == '-');

static async Task<object> VoteSummary(AppDbContext db, string track, string voter)
{
    var up = await db.SongVotes.CountAsync(v => v.TrackKey == track && v.Value == 1);
    var down = await db.SongVotes.CountAsync(v => v.TrackKey == track && v.Value == -1);
    var mine = await db.SongVotes
        .Where(v => v.TrackKey == track && v.VoterId == voter)
        .Select(v => (int?)v.Value)
        .FirstOrDefaultAsync() ?? 0;
    return new { up, down, mine };
}
