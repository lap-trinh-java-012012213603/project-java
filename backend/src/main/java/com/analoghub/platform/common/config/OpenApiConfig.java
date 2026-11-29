package com.analoghub.platform.common.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import lombok.Getter;
import lombok.Setter;
import org.springdoc.core.models.GroupedOpenApi;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Getter
@Setter
@Configuration
@ConfigurationProperties(prefix = "app.openapi")
public class OpenApiConfig {

    public static final String BASE_PACKAGE = "com.analoghub.platform";
    private static final String SECURITY_SCHEME_NAME = "bearerAuth";

    private String title;
    private String version;
    private String description;
    private String contactName;
    private String contactEmail;

    @Bean
    public OpenAPI analogHubOpenAPI() {
        return new OpenAPI()
                .info(new Info()
                        .title(title)
                        .version(version)
                        .description(description)
                        .contact(new Contact().name(contactName).email(contactEmail)))
                .addSecurityItem(new SecurityRequirement().addList(SECURITY_SCHEME_NAME))
                .components(new Components()
                        .addSecuritySchemes(SECURITY_SCHEME_NAME,
                                new SecurityScheme()
                                        .name(SECURITY_SCHEME_NAME)
                                        .type(SecurityScheme.Type.HTTP)
                                        .scheme("bearer")
                                        .bearerFormat("JWT")));
    }

    @Bean
    public GroupedOpenApi commonApiGroup() {
        return buildModuleGroup("01-common", "01. Common Infrastructure", "common");
    }

    @Bean
    public GroupedOpenApi securityApiGroup() {
        return buildModuleGroup("02-security", "02. Security & Auth Guards", "security");
    }

    @Bean
    public GroupedOpenApi platformConfigApiGroup() {
        return buildModuleGroup("03-platformconfig", "03. Platform Config & Fees", "platformconfig");
    }

    @Bean
    public GroupedOpenApi iamApiGroup() {
        return buildModuleGroup("04-iam", "04. Identity & Access Management (IAM)", "iam");
    }

    @Bean
    public GroupedOpenApi paymentApiGroup() {
        return buildModuleGroup("05-payment", "05. Payment, VNPay, Wallet & Escrow", "payment");
    }

    @Bean
    public GroupedOpenApi deliveryApiGroup() {
        return buildModuleGroup("06-delivery", "06. Delivery & 3PL Logistics", "delivery");
    }

    @Bean
    public GroupedOpenApi filmLabApiGroup() {
        return buildModuleGroup("07-filmlab", "07. Film Lab Directory & Management", "filmlab");
    }

    @Bean
    public GroupedOpenApi messagingApiGroup() {
        return buildModuleGroup("08-messaging", "08. Realtime Messaging & Chat", "messaging");
    }

    @Bean
    public GroupedOpenApi labWorkflowApiGroup() {
        return buildModuleGroup("09-labworkflow", "09. Lab Darkroom Workflow & Kanban", "labworkflow");
    }

    @Bean
    public GroupedOpenApi digitalArchiveApiGroup() {
        return buildModuleGroup("10-digitalarchive", "10. Digital Film Archive", "digitalarchive");
    }

    @Bean
    public GroupedOpenApi bookingApiGroup() {
        return buildModuleGroup("11-booking", "11. Film Lab Booking & Orders", "booking");
    }

    @Bean
    public GroupedOpenApi marketplaceApiGroup() {
        return buildModuleGroup("12-marketplace", "12. C2C Film Gear Marketplace", "marketplace");
    }

    @Bean
    public GroupedOpenApi communityApiGroup() {
        return buildModuleGroup("13-community", "13. Community, Articles & Workshops", "community");
    }

    @Bean
    public GroupedOpenApi searchApiGroup() {
        return buildModuleGroup("14-search", "14. Elasticsearch Discovery & Search", "search");
    }

    @Bean
    public GroupedOpenApi aiAssistantApiGroup() {
        return buildModuleGroup("15-aiassistant", "15. AI Assistant (RAG, RecSys, CV, RBL)", "aiassistant");
    }

    @Bean
    public GroupedOpenApi notificationApiGroup() {
        return buildModuleGroup("16-notification", "16. Notifications", "notification");
    }

    @Bean
    public GroupedOpenApi adminApiGroup() {
        return buildModuleGroup("17-admin", "17. Admin Governance, Disputes & Audits", "admin");
    }

    private GroupedOpenApi buildModuleGroup(String group, String displayName, String subPackage) {
        return GroupedOpenApi.builder()
                .group(group)
                .displayName(displayName)
                .packagesToScan(BASE_PACKAGE + "." + subPackage)
                .build();
    }
}