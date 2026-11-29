package com.analoghub.platform.aiassistant.repository;

import com.analoghub.platform.aiassistant.domain.RblEvaluationSample;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface RblEvaluationSampleRepository extends JpaRepository<RblEvaluationSample, UUID> {

    List<RblEvaluationSample> findByRunIdOrderByCreatedAtAsc(UUID runId);

    long countByRunId(UUID runId);
}
