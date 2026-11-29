package com.analoghub.platform.aiassistant.repository;

import com.analoghub.platform.aiassistant.domain.RblEvaluationRun;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface RblEvaluationRunRepository extends JpaRepository<RblEvaluationRun, UUID> {

    List<RblEvaluationRun> findAllByOrderByRunDateDesc();
}
