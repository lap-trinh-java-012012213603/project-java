package com.analoghub.platform.filmlab.repository;

import com.analoghub.platform.filmlab.domain.LabDailyAnalytics;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface LabDailyAnalyticsRepository extends JpaRepository<LabDailyAnalytics, UUID> {
    Optional<LabDailyAnalytics> findByLabIdAndMetricDate(UUID labId, LocalDate metricDate);

    List<LabDailyAnalytics> findByLabIdAndMetricDateBetweenOrderByMetricDateAsc(
            UUID labId,
            LocalDate fromDate,
            LocalDate toDate
    );
}
