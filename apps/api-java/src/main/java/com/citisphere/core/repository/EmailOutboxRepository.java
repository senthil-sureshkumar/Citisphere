package com.citisphere.core.repository;

import com.citisphere.core.domain.EmailOutbox;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EmailOutboxRepository extends JpaRepository<EmailOutbox, String> {
}
