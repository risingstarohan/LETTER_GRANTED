package in.letterportal;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class AdminAccountInitializer implements ApplicationRunner {
    private final AdminAccountRepository accountRepository;
    private final PasswordEncoder passwordEncoder;
    private final String username;
    private final String password;

    public AdminAccountInitializer(AdminAccountRepository accountRepository, PasswordEncoder passwordEncoder,
            @Value("${app.admin-username}") String username, @Value("${app.admin-password}") String password) {
        this.accountRepository = accountRepository;
        this.passwordEncoder = passwordEncoder;
        this.username = username;
        this.password = password;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!accountRepository.existsById(1L)) {
            accountRepository.save(new AdminAccount(1L, username, passwordEncoder.encode(password)));
        }
    }
}