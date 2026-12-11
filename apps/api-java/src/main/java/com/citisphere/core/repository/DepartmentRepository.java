package com.citisphere.core.repository;

import com.citisphere.core.domain.Department;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DepartmentRepository extends JpaRepository<Department, String> {

    Optional<Department> findByIdAndOrganizationId(String id, String organizationId);

    List<Department> findByOrganizationIdOrderByNameAsc(String organizationId);
}
