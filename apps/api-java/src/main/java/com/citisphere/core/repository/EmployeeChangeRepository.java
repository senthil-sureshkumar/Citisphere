package com.citisphere.core.repository;

import com.citisphere.core.domain.EmployeeChange;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EmployeeChangeRepository extends JpaRepository<EmployeeChange, String> {
}
