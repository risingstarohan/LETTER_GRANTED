package in.letterportal;

import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AdminAccountRepository accountRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    public AuthController(AdminAccountRepository accountRepository, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.accountRepository = accountRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @PostMapping("/login")
    public Map<String, String> login(@RequestBody LoginRequest request) {
        if (request == null || request.username() == null || request.password() == null)
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid username or password");
        AdminAccount account = accountRepository.findById(1L)
            .filter(candidate -> candidate.getUsername().equals(request.username()))
            .filter(candidate -> passwordEncoder.matches(request.password(), candidate.getPasswordHash()))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid username or password"));
        return Map.of("token", jwtService.create(account.getUsername(), account.getCredentialVersion()), "username", account.getUsername());
    }

    @PostMapping("/credentials")
    public Map<String, String> updateCredentials(@RequestBody CredentialsRequest request, Authentication authentication) {
        if (request == null || request.currentPassword() == null || request.username() == null)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Current password and username are required");

        AdminAccount account = accountRepository.findById(1L)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Admin account is unavailable"));
        if (!account.getUsername().equals(authentication.getName()) ||
                !passwordEncoder.matches(request.currentPassword(), account.getPasswordHash()))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Current password is incorrect");

        String nextUsername = request.username().trim();
        if (nextUsername.length() < 3 || nextUsername.length() > 80)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Username must be between 3 and 80 characters");

        String nextPassword = request.newPassword();
        if (nextPassword != null && !nextPassword.isEmpty()) {
            if (nextPassword.length() < 8 || nextPassword.length() > 72)
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "New password must be between 8 and 72 characters");
            account.setPasswordHash(passwordEncoder.encode(nextPassword));
        }

        account.setUsername(nextUsername);
        account.incrementCredentialVersion();
        accountRepository.save(account);
        return Map.of("token", jwtService.create(account.getUsername(), account.getCredentialVersion()), "username", account.getUsername());
    }

    public record LoginRequest(String username, String password) {}
    public record CredentialsRequest(String currentPassword, String username, String newPassword) {}
}
