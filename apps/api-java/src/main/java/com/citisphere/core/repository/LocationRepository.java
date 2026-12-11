package com.citisphere.core.repository;

import com.citisphere.core.domain.Location;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LocationRepository extends JpaRepository<Location, String> {

    Optional<Location> findByIdAndOrganizationId(String id, String organizationId);

    List<Location> findByOrganizationIdOrderByNameAsc(String organizationId);
}
