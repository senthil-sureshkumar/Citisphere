package com.citisphere.core.repository;

import com.citisphere.core.domain.Team;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TeamRepository extends JpaRepository<Team, String> {

    Optional<Team> findByIdAndOrganizationId(String id, String organizationId);

    List<Team> findByOrganizationIdOrderByNameAsc(String organizationId);
}
