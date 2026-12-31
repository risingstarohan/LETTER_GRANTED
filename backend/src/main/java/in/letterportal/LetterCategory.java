package in.letterportal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "letter_categories")
public class LetterCategory {
    @Id
    @Column(length = 80)
    private String categoryKey;

    @Column(nullable = false, length = 80, unique = true)
    private String name;

    protected LetterCategory() {}

    public LetterCategory(String categoryKey, String name) {
        this.categoryKey = categoryKey;
        this.name = name;
    }

    public String getCategoryKey() { return categoryKey; }
    public String getName() { return name; }
}