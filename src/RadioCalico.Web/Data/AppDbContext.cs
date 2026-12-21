using Microsoft.EntityFrameworkCore;
using RadioCalico.Web.Models;

namespace RadioCalico.Web.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<ContactMessage> ContactMessages => Set<ContactMessage>();
    public DbSet<SongVote> SongVotes => Set<SongVote>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<ContactMessage>(entity =>
        {
            entity.Property(e => e.Name).HasMaxLength(200).IsRequired();
            entity.Property(e => e.Email).HasMaxLength(320).IsRequired();
            entity.Property(e => e.Message).HasMaxLength(4000).IsRequired();
            entity.HasIndex(e => e.CreatedUtc);
        });

        modelBuilder.Entity<SongVote>(entity =>
        {
            entity.Property(e => e.TrackKey).HasMaxLength(300).IsRequired();
            entity.Property(e => e.VoterId).HasMaxLength(64).IsRequired();
            entity.HasIndex(e => new { e.TrackKey, e.VoterId }).IsUnique();
        });
    }
}
