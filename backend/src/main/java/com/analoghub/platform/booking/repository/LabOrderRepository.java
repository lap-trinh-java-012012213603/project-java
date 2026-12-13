package com.analoghub.platform.booking.repository;

import com.analoghub.platform.booking.domain.LabOrder;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface LabOrderRepository extends JpaRepository<LabOrder, UUID> {
    List<LabOrder> findByCustomerIdOrderByCreatedAtDesc(UUID customerId);

    List<LabOrder> findByLabIdOrderByCreatedAtDesc(UUID labId);

    Optional<LabOrder> findByLabIdAndOrderCodeIgnoreCase(UUID labId, String orderCode);

    List<LabOrder> findByLabIdAndCreatedAtBetweenOrderByCreatedAtAsc(UUID labId, Instant from, Instant to);

    List<LabOrder> findByStatusAndPaymentExpiresAtBefore(String status, Instant paymentExpiresAt);

    @Query("""
            SELECT o FROM LabOrder o
            WHERE o.labId = :labId
              AND (:status IS NULL OR :status = '' OR o.status = :status)
              AND (:orderCode IS NULL OR :orderCode = '' OR LOWER(o.orderCode) LIKE LOWER(CONCAT('%', :orderCode, '%')))
            ORDER BY o.createdAt DESC
            """)
    Page<LabOrder> searchLabOrders(
            @Param("labId") UUID labId,
            @Param("status") String status,
            @Param("orderCode") String orderCode,
            Pageable pageable
    );
}
