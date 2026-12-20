package com.mediqueue.beta;

import com.mediqueue.dto.*;
import com.mediqueue.entity.enums.Gender;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.exception.InvalidOperationException;
import java.lang.reflect.Type;
import java.time.LocalDate;
import java.util.Set;
import org.springframework.context.annotation.Profile;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpInputMessage;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.RequestBodyAdviceAdapter;

@ControllerAdvice
@Profile("beta")
public class SyntheticInput extends RequestBodyAdviceAdapter {
    private static final Set<String> EXAMPLES = Set.of("Mild headache", "Cough and runny nose",
            "Severe chest pain and difficulty breathing");

    @Override
    public boolean supports(MethodParameter parameter, Type type, Class<? extends HttpMessageConverter<?>> converter) {
        return type == RegisterRequest.class || type == PatientCreateRequest.class
                || type == AppointmentCreateRequest.class || type == AiTriageAssessmentRequest.class;
    }

    @Override
    public Object afterBodyRead(Object body, HttpInputMessage input, MethodParameter parameter, Type type,
                                Class<? extends HttpMessageConverter<?>> converter) {
        boolean valid = switch (body) {
            case RegisterRequest r -> r.patient()==null && r.role()==UserRole.PATIENT && r.email()!=null
                && r.email().matches("tester-[a-f0-9]{16}@beta\\.example\\.test")
                && ("SIM-"+r.email().substring(7,23)).equals(r.phone())
                && r.password()!=null && r.password().length()>=15 && r.password().length()<=72;
            case PatientCreateRequest p -> p.fullName()!=null && p.fullName().matches("Tester [a-f0-9]{6}")
                && p.madeasiHealthId()!=null && p.madeasiHealthId().matches("DEMO-[a-f0-9]{16}")
                && LocalDate.of(2000,1,1).equals(p.dateOfBirth()) && p.gender()==Gender.OTHER
                && p.bloodGroup()==null && p.address()==null && p.emergencyContactName()==null
                && p.emergencyContactPhone()==null && p.allergiesSummary()==null && p.chronicConditions()==null;
            case AppointmentCreateRequest a -> "Demo visit".equals(a.chiefComplaint()) && a.slotTime()!=null
                && a.appointmentType()!=com.mediqueue.entity.enums.AppointmentType.EMERGENCY_PRIORITY
                && !Boolean.TRUE.equals(a.isEmergencyPriority()) && a.priorityLevel()==null && a.tokenNumber()==null
                && a.estimatedWaitMins()==null;
            case AiTriageAssessmentRequest t -> t.symptoms()!=null && EXAMPLES.contains(t.symptoms())
                && t.appointmentId()==null;
            default -> false;
        };
        if (!valid) throw new InvalidOperationException("Use only generated beta identities and demonstration examples.");
        return body;
    }
}
