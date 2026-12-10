package com.analoghub.platform.filmlab;

import com.analoghub.platform.common.exception.TenantAccessDeniedException;
import com.analoghub.platform.security.AuthenticatedUser;
import com.analoghub.platform.security.LabTenantGuard;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest
class MultiTenantLabGuardIntegrationTest {

    @Container
    static final PostgreSQLContainer postgres = new PostgreSQLContainer(
            DockerImageName.parse("pgvector/pgvector:pg16").asCompatibleSubstituteFor("postgres")
    );

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired
    private LabTenantGuard labTenantGuard;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void lab1Technician_shouldAccessLab1_andBeBlocked403ForLab2() {
        UUID owner1Id = UUID.randomUUID();
        UUID owner2Id = UUID.randomUUID();
        UUID tech1Id = UUID.randomUUID();
        UUID lab1Id = UUID.randomUUID();
        UUID lab2Id = UUID.randomUUID();

        // Seed 2 chủ Lab và 2 Film Lab độc lập trong PostgreSQL Testcontainers
        insertUser(owner1Id, "owner1-" + owner1Id + "@analoghub.test");
        insertUser(owner2Id, "owner2-" + owner2Id + "@analoghub.test");
        insertUser(tech1Id, "tech1-" + tech1Id + "@analoghub.test");

        insertLab(lab1Id, owner1Id, "lab-1-" + lab1Id, "Saigon Film Lab 1");
        insertLab(lab2Id, owner2Id, "lab-2-" + lab2Id, "Hanoi Film Lab 2");

        // Giả lập phiên đăng nhập của kỹ thuật viên chỉ thuộc Lab 1
        AuthenticatedUser lab1Technician = AuthenticatedUser.builder()
                .userId(tech1Id)
                .jti(UUID.randomUUID().toString())
                .roles(Set.of("LAB_STAFF"))
                .labIds(Set.of(lab1Id))
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(900))
                .build();

        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(lab1Technician, null, lab1Technician.getAuthorities())
        );

        // 1. Truy cập dữ liệu Lab 1 -> hợp lệ
        assertThat(labTenantGuard.hasLabAccess(lab1Id)).isTrue();
        assertThatCode(() -> labTenantGuard.requireLabAccess(lab1Id))
                .doesNotThrowAnyException();

        // 2. Truy cập dữ liệu Lab 2 -> bị chặn 403 (TenantAccessDeniedException)
        assertThat(labTenantGuard.hasLabAccess(lab2Id)).isFalse();
        assertThatThrownBy(() -> labTenantGuard.requireLabAccess(lab2Id))
                .isInstanceOf(TenantAccessDeniedException.class);
    }

    private void insertUser(UUID userId, String email) {
        jdbcTemplate.update(
                """
                INSERT INTO iam_users (id, email, password_hash, full_name, account_status, created_at, updated_at, version)
                VALUES (?, ?, 'hashed-password', 'Test User', 'ACTIVE', now(), now(), 0)
                """,
                userId, email
        );
    }

    private void insertLab(UUID labId, UUID ownerUserId, String slug, String name) {
        jdbcTemplate.update(
                """
                INSERT INTO lab_film_labs (id, owner_user_id, slug, name, full_address, district_code, province_code, status, created_at, updated_at, version)
                VALUES (?, ?, ?, ?, '123 Le Loi, Q1', '760', '79', 'ACTIVE', now(), now(), 0)
                """,
                labId, ownerUserId, slug, name
        );
    }
}