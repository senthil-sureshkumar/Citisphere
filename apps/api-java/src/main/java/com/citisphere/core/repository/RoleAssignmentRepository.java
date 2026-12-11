package com.citisphere.core.repository;

import com.citisphere.core.domain.RoleAssignment;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RoleAssignmentRepository extends JpaRepository<RoleAssignment, String> {

    List<RoleAssignment> findByUserId(String userId);
}
