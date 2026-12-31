package in.letterportal;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class AdminAccountInitializer implements ApplicationRunner {
    private final AdminAccountRepository accountRepository;
    private final LetterCategoryRepository categoryRepository;
    private final PasswordEncoder passwordEncoder;
    private final String username;
    private final String password;

    public AdminAccountInitializer(AdminAccountRepository accountRepository, LetterCategoryRepository categoryRepository, PasswordEncoder passwordEncoder,
            @Value("${app.admin-username}") String username, @Value("${app.admin-password}") String password) {
        this.accountRepository = accountRepository;
        this.categoryRepository = categoryRepository;
        this.passwordEncoder = passwordEncoder;
        this.username = username;
        this.password = password;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!accountRepository.existsById(1L)) {
            accountRepository.save(new AdminAccount(1L, username, passwordEncoder.encode(password)));
        }
        if (!categoryRepository.existsById("CLUB_MEMBERSHIP")) {
            categoryRepository.save(new LetterCategory("CLUB_MEMBERSHIP", "Club Membership"));
        }
        if (!categoryRepository.existsById("EVENT_CERTIFICATE")) {
            categoryRepository.save(new LetterCategory("EVENT_CERTIFICATE", "Event Certificates"));
        }
    }
}