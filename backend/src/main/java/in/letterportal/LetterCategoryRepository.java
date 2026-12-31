package in.letterportal;

import org.springframework.data.jpa.repository.JpaRepository;

public interface LetterCategoryRepository extends JpaRepository<LetterCategory, String> {
    boolean existsByNameIgnoreCase(String name);
}