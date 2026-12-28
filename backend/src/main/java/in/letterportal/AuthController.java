package in.letterportal;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    @Value("${app.admin-username}") private String username;
    @Value("${app.admin-password}") private String password;
    private final JwtService jwtService;
    public AuthController(JwtService jwtService) { this.jwtService = jwtService; }

    @PostMapping("/login")
    public Map<String, String> login(@RequestBody LoginRequest request) {
        if (request == null || !username.equals(request.username()) || !password.equals(request.password()))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid username or password");
        return Map.of("token", jwtService.create(username), "username", username);
    }
    public record LoginRequest(String username, String password) {}
}
