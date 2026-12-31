package in.letterportal;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import java.io.*;
import java.nio.file.*;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@RestController
public class LetterController {
    private final LetterRepository repository;
    private final LetterCategoryRepository categoryRepository;
    private final Path uploadDir;

    public LetterController(LetterRepository repository, LetterCategoryRepository categoryRepository, @Value("${app.upload-dir}") String uploadDir) throws IOException {
        this.repository = repository;
        this.categoryRepository = categoryRepository;
        this.uploadDir = Paths.get(uploadDir).toAbsolutePath().normalize();
        Files.createDirectories(this.uploadDir);
    }

    @GetMapping("/api/admin/letters")
    public List<LetterDto> list() {
        return repository.findAll().stream().sorted(Comparator.comparing(LetterRecord::getCreatedAt).reversed())
            .map(this::dto).collect(Collectors.toList());
    }

    @GetMapping("/api/admin/categories")
    public List<CategoryDto> categories() {
        return categoryRepository.findAll().stream()
            .sorted(Comparator.comparing(LetterCategory::getName, String.CASE_INSENSITIVE_ORDER))
            .map(category -> categoryDto(category, categoryDocumentCount(category.getCategoryKey())))
            .collect(Collectors.toList());
    }

    @PostMapping("/api/admin/categories")
    public CategoryDto createCategory(@RequestBody CategoryRequest req) {
        if (req.name() == null || !req.name().trim().matches("[A-Za-z0-9][A-Za-z0-9 &()_.'-]{0,79}"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Category name must be 1-80 letters, numbers, spaces, or basic punctuation");
        String name = req.name().trim();
        if (categoryRepository.existsByNameIgnoreCase(name))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A category with this name already exists");
        String key = categoryKey(name);
        if (categoryRepository.existsById(key))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A category with a similar name already exists");
        LetterCategory category = categoryRepository.save(new LetterCategory(key, name));
        return categoryDto(category, 0);
    }

    @DeleteMapping("/api/admin/categories/{categoryKey}")
    public ResponseEntity<Void> deleteCategory(@PathVariable String categoryKey) {
        LetterCategory category = categoryRepository.findById(categoryKey)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Category not found"));
        if ("CLUB_MEMBERSHIP".equals(categoryKey))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The default Club Membership category cannot be removed");
        if (categoryDocumentCount(categoryKey) > 0)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Move all documents out of this category before removing it");
        categoryRepository.delete(category);
        return ResponseEntity.noContent().build();
    }

    @PostMapping(value="/api/admin/letters/upload", consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public LetterDto upload(@RequestParam String letterId, @RequestParam String recipientName,
        @RequestParam String title, @RequestParam(required=false, defaultValue="") String designation,
        @RequestParam(required=false, defaultValue="") String domain,
        @RequestParam(required=false) String category,
        @RequestParam(required=false, defaultValue="") String description, @RequestParam("file") MultipartFile file) throws IOException {
        validate(letterId, recipientName, title);
        if (file.isEmpty() || file.getSize() > 10 * 1024 * 1024) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "PDF is empty or exceeds 10 MB");
        if (!"application/pdf".equalsIgnoreCase(file.getContentType()) || !hasPdfSignature(file))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please upload a valid PDF file");
        String stored = UUID.randomUUID() + ".pdf";
        Files.copy(file.getInputStream(), safePath(stored));
        try {
            LetterRecord record = new LetterRecord();
            fill(record, letterId, recipientName, title, designation, domain, category, description, stored);
            record.setPdfData(Files.readAllBytes(safePath(stored)));
            return dto(repository.save(record));
        } catch (RuntimeException ex) {
            Files.deleteIfExists(safePath(stored));
            throw ex;
        }
    }

    @PostMapping("/api/admin/letters/generate")
    public LetterDto generate(@RequestBody GenerateRequest req) throws IOException {
        validate(req.letterId(), req.recipientName(), req.title());
        String stored = UUID.randomUUID() + ".pdf";
        createPdf(safePath(stored), req);
        try {
            LetterRecord record = new LetterRecord();
            fill(record, req.letterId(), req.recipientName(), req.title(),
                nullSafe(req.designation()), nullSafe(req.domain()), req.category(), nullSafe(req.body()), stored);
            record.setPdfData(Files.readAllBytes(safePath(stored)));
            return dto(repository.save(record));
        } catch (RuntimeException ex) {
            Files.deleteIfExists(safePath(stored));
            throw ex;
        }
    }

    @GetMapping("/api/public/letters/{letterId}")
    public LetterDto lookup(@PathVariable String letterId) {
        return dto(find(letterId));
    }

    @GetMapping("/api/public/letters/{letterId}/pdf")
    public ResponseEntity<Resource> pdf(@PathVariable String letterId, @RequestParam(defaultValue="false") boolean download) {
        LetterRecord record = find(letterId);
        Resource resource;
        if (record.getPdfData() != null && record.getPdfData().length > 0) {
            resource = new ByteArrayResource(record.getPdfData());
        } else {
            FileSystemResource fileResource = new FileSystemResource(safePath(record.getStoredFilename()));
            if (!fileResource.exists()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "PDF not found");
            resource = fileResource;
        }
        String disposition = (download ? "attachment" : "inline") + "; filename=\"" + record.getLetterId().replaceAll("[^A-Za-z0-9._-]", "_") + ".pdf\"";
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
            .header(HttpHeaders.CONTENT_DISPOSITION, disposition)
            .header("X-Content-Type-Options", "nosniff").body(resource);
    }

    @PutMapping(value="/api/admin/letters/{id}", consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public LetterDto update(@PathVariable Long id, @RequestParam String letterId,
        @RequestParam String recipientName, @RequestParam String title,
        @RequestParam(required=false, defaultValue="") String designation,
        @RequestParam(required=false, defaultValue="") String domain,
        @RequestParam(required=false) String category,
        @RequestParam(required=false, defaultValue="") String description,
        @RequestParam(required=false) MultipartFile file) throws IOException {
        LetterRecord record = repository.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Letter not found"));
        validateUpdate(id, letterId, recipientName, title);
        if (file != null && !file.isEmpty()) {
            if (file.getSize() > 10 * 1024 * 1024 || !"application/pdf".equalsIgnoreCase(file.getContentType()) || !hasPdfSignature(file))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Please upload a valid PDF file under 10 MB");
            String stored = UUID.randomUUID() + ".pdf";
            Files.copy(file.getInputStream(), safePath(stored));
            Files.deleteIfExists(safePath(record.getStoredFilename()));
            record.setStoredFilename(stored);
            record.setPdfData(Files.readAllBytes(safePath(stored)));
        }
        record.setLetterId(letterId.trim()); record.setRecipientName(recipientName.trim()); record.setTitle(title.trim());
        record.setDesignation(designation); record.setDomain(domain); record.setCategory(normalizeCategory(category)); record.setDescription(description);
        return dto(repository.save(record));
    }

    @DeleteMapping("/api/admin/letters/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) throws IOException {
        LetterRecord record = repository.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Letter not found"));
        repository.delete(record);
        Files.deleteIfExists(safePath(record.getStoredFilename()));
        return ResponseEntity.noContent().build();
    }

    private LetterRecord find(String id) {
        return repository.findByLetterIdIgnoreCase(id.trim())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No letter found for this ID"));
    }
    private void validate(String id, String recipient, String title) {
        if (id == null || !id.trim().matches("[A-Za-z0-9_-]{1,80}"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "ID must be 1–80 letters, numbers, hyphens or underscores");
        if (recipient == null || recipient.isBlank() || recipient.length() > 160 || title == null || title.isBlank() || title.length() > 200)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Recipient and title are required");
        if (repository.existsByLetterIdIgnoreCase(id.trim()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This letter ID is already registered");
    }
    private void validateUpdate(Long id, String letterId, String recipient, String title) {
        if (letterId == null || !letterId.trim().matches("[A-Za-z0-9_-]{1,80}"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "ID must be 1–80 letters, numbers, hyphens or underscores");
        if (recipient == null || recipient.isBlank() || recipient.length() > 160 || title == null || title.isBlank() || title.length() > 200)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Recipient and title are required");
        repository.findByLetterIdIgnoreCase(letterId.trim()).ifPresent(existing -> {
            if (!existing.getId().equals(id)) throw new ResponseStatusException(HttpStatus.CONFLICT, "This letter ID is already registered");
        });
    }
    private boolean hasPdfSignature(MultipartFile file) throws IOException {
        byte[] bytes = file.getInputStream().readNBytes(5);
        return Arrays.equals(bytes, "%PDF-".getBytes(java.nio.charset.StandardCharsets.US_ASCII));
    }
    private Path safePath(String filename) {
        Path path = uploadDir.resolve(filename).normalize();
        if (!path.startsWith(uploadDir)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid file path");
        return path;
    }
    private void fill(LetterRecord r, String id, String recipient, String title, String designation, String domain, String category, String description, String stored) {
        r.setLetterId(id.trim()); r.setRecipientName(recipient.trim()); r.setTitle(title.trim());
        r.setDesignation(designation); r.setDomain(domain); r.setCategory(normalizeCategory(category)); r.setDescription(description); r.setStoredFilename(stored);
    }
    private String normalizeCategory(String category) {
        if (category == null || category.isBlank()) return "CLUB_MEMBERSHIP";
        String normalized = category.trim().toUpperCase(Locale.ROOT);
        if (!categoryRepository.existsById(normalized))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose an available document category");
        return normalized;
    }
    private String categoryKey(String name) {
        return name.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", "_").replaceAll("^_|_$", "");
    }
    private long categoryDocumentCount(String categoryKey) {
        long count = repository.countByCategory(categoryKey);
        return "CLUB_MEMBERSHIP".equals(categoryKey) ? count + repository.countByCategoryIsNull() : count;
    }
    private CategoryDto categoryDto(LetterCategory category, long documentCount) {
        return new CategoryDto(category.getCategoryKey(), category.getName(), documentCount);
    }
    private String nullSafe(String s) { return s == null ? "" : s; }
    private LetterDto dto(LetterRecord r) {
        return new LetterDto(r.getId(), r.getLetterId(), r.getRecipientName(), r.getTitle(),
            r.getDesignation(), r.getDomain(), r.getCategory(), r.getDescription(), r.getCreatedAt().toString());
    }
    private void createPdf(Path path, GenerateRequest req) throws IOException {
        try (PDDocument doc = new PDDocument()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                cs.beginText();
                cs.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD), 18);
                cs.newLineAtOffset(72, 730); cs.showText(sanitize(req.title(), 90)); cs.newLineAtOffset(0, -42);
                cs.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 11);
                cs.showText("Date: " + LocalDate.now()); cs.newLineAtOffset(0, -35);
                cs.showText("To: " + sanitize(req.recipientName(), 100)); cs.newLineAtOffset(0, -20);
                if (req.designation() != null && !req.designation().isBlank()) {
                    cs.showText("Designation: " + sanitize(req.designation(), 100)); cs.newLineAtOffset(0, -20);
                }
                if (req.domain() != null && !req.domain().isBlank()) {
                    cs.showText("Club domain: " + sanitize(req.domain(), 100)); cs.newLineAtOffset(0, -30);
                }
                String body = sanitize(req.body(), 5000);
                for (String line : wrap(body, 90)) { cs.showText(line); cs.newLineAtOffset(0, -17); }
                cs.newLineAtOffset(0, -40); cs.showText("Document ID: " + sanitize(req.letterId(), 80));
                cs.endText();
            }
            doc.save(path.toFile());
        }
    }
    private String sanitize(String s, int max) {
        if (s == null) return "";
        return s.replaceAll("[^\\x20-\\x7E]", "?").replaceAll("[\\r\\n\\t]", " ").substring(0, Math.min(s.replaceAll("[^\\x20-\\x7E]", "?").replaceAll("[\\r\\n\\t]", " ").length(), max));
    }
    private List<String> wrap(String s, int width) {
        List<String> lines = new ArrayList<>();
        for (String paragraph : s.split("\\R")) {
            StringBuilder line = new StringBuilder();
            for (String word : paragraph.split("\\s+")) {
                if (line.length() > 0 && line.length() + word.length() + 1 > width) { lines.add(line.toString()); line.setLength(0); }
                if (line.length() > 0) line.append(' ');
                line.append(word);
            }
            lines.add(line.toString());
        }
        return lines;
    }
    public record LetterDto(Long id, String letterId, String recipientName, String title, String designation, String domain, String category, String description, String createdAt) {}
    public record GenerateRequest(String letterId, String recipientName, String title, String designation, String domain, String body, String category) {}
    public record CategoryRequest(String name) {}
    public record CategoryDto(String key, String name, long documentCount) {}
}
