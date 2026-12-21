namespace RadioCalico.Web.Models;

// One vote per (track, voter). Voting again changes the row; value 0 removes it.
public class SongVote
{
    public int Id { get; set; }
    public required string TrackKey { get; set; }
    public required string VoterId { get; set; }
    public short Value { get; set; }          // 1 = upvote, -1 = downvote
    public DateTime CreatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedUtc { get; set; } = DateTime.UtcNow;
}

public record VoteRequest(string? Track, string? Voter, int? Value);
