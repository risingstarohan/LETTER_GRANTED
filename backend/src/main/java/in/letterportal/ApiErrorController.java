package in.letterportal;

import java.util.Map;
import org.springframework.boot.web.servlet.error.ErrorController;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;

@RestController
public class ApiErrorController implements ErrorController {
    @RequestMapping("/error")
    public ResponseEntity<Map<String, Object>> handleError(HttpServletRequest request) {
        Object statusObject = request.getAttribute(RequestDispatcher.ERROR_STATUS_CODE);
        int status = statusObject instanceof Integer ? (Integer) statusObject : 404;
        String path = request.getAttribute(RequestDispatcher.ERROR_REQUEST_URI) instanceof String uri ? uri : "/error";
        HttpStatus httpStatus = HttpStatus.resolve(status);
        if (httpStatus == null) httpStatus = HttpStatus.NOT_FOUND;
        return ResponseEntity.status(httpStatus).body(Map.of(
            "status", status,
            "error", httpStatus.getReasonPhrase(),
            "path", path
        ));
    }
}
