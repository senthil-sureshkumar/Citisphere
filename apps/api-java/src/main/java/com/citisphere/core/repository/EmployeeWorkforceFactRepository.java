package com.citisphere.core.repository;

import com.citisphere.core.domain.EmployeeWorkforceFact;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EmployeeWorkforceFactRepository extends JpaRepository<EmployeeWorkforceFact, String> {
}
