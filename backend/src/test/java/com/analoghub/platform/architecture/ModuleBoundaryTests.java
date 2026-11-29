package com.analoghub.platform.architecture;

import com.analoghub.platform.AnaloghubBackendApplication;
import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.core.domain.JavaAccess;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OneToOne;
import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;
import org.springframework.security.access.prepost.PreAuthorize;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.methods;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noFields;

/**
 * Kiểm thử tự động bảo vệ các Nguyên tắc Kiến trúc Modular Monolith của AnalogHub (Zero Cycles + ArchUnit).
 */
@AnalyzeClasses(packages = "com.analoghub.platform", importOptions = ImportOption.DoNotIncludeTests.class)
public class ModuleBoundaryTests {

    private static final String BASE_PKG = "com.analoghub.platform.";

    /**
     * Nguyên tắc 1 & 4: Kiểm tra cấu trúc Modular Monolith trên toàn bộ 17 modules (Zero Cycles).
     */
    @Test
    void verifyModularStructureAndAcyclicDependencies() {
        ApplicationModules modules = ApplicationModules.of(AnaloghubBackendApplication.class);
        modules.verify();
    }

    /**
     * Nguyên tắc 4: Không một module nào được phép phụ thuộc ngược vào module admin (Tier 5).
     */
    @ArchTest
    static final ArchRule no_module_may_depend_on_admin = noClasses()
            .that().resideOutsideOfPackage("..admin..")
            .should().dependOnClassesThat().resideInAPackage("..admin..")
            .because("Module admin nằm ở đỉnh DAG (Tier 5); cấu hình hệ thống phải đọc qua PlatformConfigFacade.");

    /**
     * Nguyên tắc 1: Các class nằm trong package ..domain.., ..repository.., ..service.. của một module
     * không được truy cập trực tiếp từ module khác (chỉ được giao tiếp qua ..facade.., ..dto.., ..event..).
     */
    @ArchTest
    static final ArchRule module_internals_must_not_be_accessed_across_modules = classes()
            .that().resideInAnyPackage("..repository..", "..domain..", "..service..")
            .should(onlyBeAccessedWithinOwningModuleOrCommonKernel())
            .because("Không module nào được phép truy cập trực tiếp repository/domain/service của module khác (Nguyên tắc 1).");

    /**
     * Nguyên tắc 5: Chỉ module payment mới được phép truy cập vào các Repository & Domain của Sổ cái & Ví.
     */
    @ArchTest
    static final ArchRule only_payment_module_can_mutate_wallets_and_ledger = classes()
            .that().resideInAPackage("..payment.repository..")
            .or().resideInAPackage("..payment.domain..")
            .should().onlyBeAccessed().byClassesThat()
            .resideInAPackage("..payment..")
            .because("Mọi thay đổi tiền tệ bắt buộc phải đi qua sổ cái của module payment (Nguyên tắc 5).");

    /**
     * Nguyên tắc 6: Mọi endpoint trong các Controller dành riêng cho Lab Owner / Lab Member phải có @PreAuthorize.
     */
    @ArchTest
    static final ArchRule lab_owner_controllers_must_enforce_preauthorize_guard = methods()
            .that().arePublic()
            .and().areDeclaredInClassesThat(isLabScopedController())
            .should().beAnnotatedWith(PreAuthorize.class)
            .orShould().beDeclaredInClassesThat().areAnnotatedWith(PreAuthorize.class)
            .because("Mọi truy vấn của Lab Owner / Lab Member phải được bảo vệ bởi @PreAuthorize theo labId (Nguyên tắc 6).");

    /**
     * Nguyên tắc 2: Không dùng JPA relationship annotations (@ManyToOne/@OneToMany/@OneToOne/@ManyToMany) để giữ ranh giới module lỏng lẻo.
     */
    @ArchTest
    static final ArchRule no_jpa_entity_relationship_annotations_allowed = noFields()
            .should().beAnnotatedWith(ManyToOne.class)
            .orShould().beAnnotatedWith(OneToMany.class)
            .orShould().beAnnotatedWith(OneToOne.class)
            .orShould().beAnnotatedWith(ManyToMany.class)
            .because("Hệ thống chỉ tham chiếu khóa ngoại bằng UUID thô giữa các module để giữ cô lập hoàn toàn (Nguyên tắc 2).");

    private static ArchCondition<JavaClass> onlyBeAccessedWithinOwningModuleOrCommonKernel() {
        return new ArchCondition<>("only be accessed within owning top-level module (or shared Tier-0 common kernel)") {
            @Override
            public void check(JavaClass targetClass, ConditionEvents events) {
                String targetModule = extractTopLevelModule(targetClass.getPackageName());
                if (targetModule == null || "common".equals(targetModule)) {
                    return;
                }
                for (JavaAccess<?> access : targetClass.getAccessesToSelf()) {
                    JavaClass originClass = access.getOriginOwner();
                    String originModule = extractTopLevelModule(originClass.getPackageName());
                    if (originModule == null || originModule.equals(targetModule)) {
                        continue;
                    }
                    String message = String.format(
                            "Cross-module internal access violation: %s (%s) accesses %s (%s)",
                            originClass.getFullName(),
                            originModule,
                            targetClass.getFullName(),
                            targetModule
                    );
                    events.add(SimpleConditionEvent.violated(access, message));
                }
            }
        };
    }

    private static DescribedPredicate<JavaClass> isLabScopedController() {
        return new DescribedPredicate<>("be a Lab-scoped controller (LabOwner / LabKanban / LabAnalytics)") {
            @Override
            public boolean test(JavaClass javaClass) {
                if (!javaClass.getPackageName().contains(".controller")) {
                    return false;
                }
                String name = javaClass.getSimpleName();
                return name.contains("LabOwner") || name.contains("LabKanban") || name.contains("LabAnalytics");
            }
        };
    }

    private static String extractTopLevelModule(String packageName) {
        if (packageName == null || !packageName.startsWith(BASE_PKG)) {
            return null;
        }
        String remainder = packageName.substring(BASE_PKG.length());
        if (remainder.isEmpty()) {
            return null;
        }
        int dot = remainder.indexOf('.');
        return dot >= 0 ? remainder.substring(0, dot) : remainder;
    }
}
