package com.citisphere.core.repository;

import com.citisphere.core.domain.User;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<User, String> {

    Optional<User> findByOrganizationIdAndEmail(String organizationId, String email);
}
