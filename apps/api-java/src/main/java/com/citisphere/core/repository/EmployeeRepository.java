package com.citisphere.core.repository;

import com.citisphere.core.domain.Employee;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EmployeeRepository extends JpaRepository<Employee, String> {

    Optional<Employee> findByUserId(String userId);

    Optional<Employee> findByIdAndOrganizationId(String id, String organizationId);
}
