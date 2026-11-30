package com.analoghub.platform.filmlab.domain;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(
        name = "lab_daily_analytics",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_lab_daily_analytics_lab_date",
                columnNames = {"lab_id", "metric_date"}
        )
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LabDailyAnalytics {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "lab_id", nullable = false)
    private UUID labId;

    @Column(name = "metric_date", nullable = false)
    private LocalDate metricDate;

    @Builder.Default
    @Column(name = "orders_received", nullable = false)
    private int ordersReceived = 0;

    @Builder.Default
    @Column(name = "orders_completed", nullable = false)
    private int ordersCompleted = 0;

    @Builder.Default
    @Column(name = "rolls_processed", nullable = false)
    private int rollsProcessed = 0;

    @Builder.Default
    @Column(name = "rolls_blank_count", nullable = false)
    private int rollsBlankCount = 0;

    @Builder.Default
    @Column(name = "rolls_sla_breached", nullable = false)
    private int rollsSlaBreached = 0;

    @Builder.Default
    @Column(name = "gross_revenue_vnd", nullable = false, precision = 15, scale = 2)
    private BigDecimal grossRevenueVnd = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "net_revenue_vnd", nullable = false, precision = 15, scale = 2)
    private BigDecimal netRevenueVnd = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "avg_turnaround_hours", nullable = false, precision = 8, scale = 2)
    private BigDecimal avgTurnaroundHours = BigDecimal.ZERO;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "created_by")
    private UUID createdBy;

    @Column(name = "updated_by")
    private UUID updatedBy;

    @Version
    @Builder.Default
    @Column(name = "version", nullable = false)
    private Long version = 0L;
}