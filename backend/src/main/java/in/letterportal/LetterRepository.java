package in.letterportal;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface LetterRepository extends JpaRepository<LetterRecord, Long> {
    Optional<LetterRecord> findByLetterIdIgnoreCase(String letterId);
    boolean existsByLetterIdIgnoreCase(String letterId);
    long countByCategory(String category);
    long countByCategoryIsNull();
}
