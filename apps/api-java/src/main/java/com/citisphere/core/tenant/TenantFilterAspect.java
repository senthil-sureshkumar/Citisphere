package com.citisphere.core.tenant;

import com.citisphere.core.domain.TenantScoped;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.annotation.Before;
import org.hibernate.Session;
import org.springframework.stereotype.Component;

/**
 * Turns on the tenant filter before any repository call. Repository calls always run inside a service
 * transaction, so the entity manager here is the one bound to that transaction.
 */
@Aspect
@Component
public class TenantFilterAspect {

    @PersistenceContext
    private EntityManager entityManager;

    @Before("execution(* com.citisphere.core.repository.*Repository.*(..))")
    public void enableTenantFilter() {
        TenantContext.get().ifPresent(tenantId -> entityManager.unwrap(Session.class)
                .enableFilter(TenantScoped.FILTER)
                .setParameter("tenantId", tenantId));
    }
}
