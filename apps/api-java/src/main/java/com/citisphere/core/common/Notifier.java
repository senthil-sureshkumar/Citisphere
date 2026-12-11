package com.citisphere.core.common;

import com.citisphere.core.domain.Notification;
import com.citisphere.core.repository.NotificationRepository;
import org.springframework.stereotype.Component;

/** Creates an in-app notification for one user. */
@Component
public class Notifier {

    private final NotificationRepository notifications;

    public Notifier(NotificationRepository notifications) {
        this.notifications = notifications;
    }

    public void notify(String organizationId, String userId, String title, String body, String href) {
        Notification n = new Notification();
        n.setOrganizationId(organizationId);
        n.setUserId(userId);
        n.setTitle(title);
        n.setBody(body);
        n.setHref(href);
        notifications.save(n);
    }
}
