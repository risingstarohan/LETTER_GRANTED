package in.letterportal;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "letters", uniqueConstraints = @UniqueConstraint(name = "uk_letter_public_id", columnNames = "letterId"))
public class LetterRecord {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 80) private String letterId;
    @Column(nullable = false, length = 160) private String recipientName;
    @Column(nullable = false, length = 200) private String title;
    @Column(length = 160) private String designation;
    @Column(length = 160) private String domain;
    @Column(length = 500) private String description;
    @Column(length = 40) private String category = "CLUB_MEMBERSHIP";
    @Column(nullable = false, length = 500) private String storedFilename;
    @Lob
    @Column(name = "pdf_data", columnDefinition = "LONGBLOB")
    private byte[] pdfData;
    @Column(nullable = false) private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public String getLetterId() { return letterId; }
    public void setLetterId(String v) { letterId = v; }
    public String getRecipientName() { return recipientName; }
    public void setRecipientName(String v) { recipientName = v; }
    public String getTitle() { return title; }
    public void setTitle(String v) { title = v; }
    public String getDesignation() { return designation; }
    public void setDesignation(String v) { designation = v; }
    public String getDomain() { return domain; }
    public void setDomain(String v) { domain = v; }
    public String getDescription() { return description; }
    public void setDescription(String v) { description = v; }
    public String getCategory() { return category == null ? "CLUB_MEMBERSHIP" : category; }
    public void setCategory(String v) { category = v; }
    public String getStoredFilename() { return storedFilename; }
    public void setStoredFilename(String v) { storedFilename = v; }
    public byte[] getPdfData() { return pdfData; }
    public void setPdfData(byte[] v) { pdfData = v; }
    public Instant getCreatedAt() { return createdAt; }
}
