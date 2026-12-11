package com.citisphere.core.repository;

import com.citisphere.core.domain.LeavePolicy;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LeavePolicyRepository extends JpaRepository<LeavePolicy, String> {

    java.util.List<com.citisphere.core.domain.LeavePolicy> findByOrganizationIdAndActiveTrue(String organizationId);
}
