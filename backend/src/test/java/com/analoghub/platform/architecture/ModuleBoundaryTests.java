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
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.modulith.core.ApplicationModules;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.RestController;

import java.lang.reflect.Method;
import java.util.HashMap;
import java.util.Map;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.methods;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noFields;
import static org.assertj.core.api.Assertions.assertThat;

@AnalyzeClasses(packages = "com.analoghub.platform", importOptions = ImportOption.DoNotIncludeTests.class)
public class ModuleBoundaryTests {

    private static final String BASE_PKG = "com.analoghub.platform.";

    @Test
    void verifyModularStructureAndAcyclicDependencies() {
        ApplicationModules modules = ApplicationModules.of(AnaloghubBackendApplication.class);
        modules.verify();
    }

    @Test
    void verifyNoDuplicateModuleEventListenersPerModule() throws ClassNotFoundException {
        boolean be08Merged = isClassPresent("com.analoghub.platform.common.outbox.OutboxDeadLetter");
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Component.class));

        Map<String, String> seenModuleEventPairs = new HashMap<>();
        for (BeanDefinition bd : scanner.findCandidateComponents("com.analoghub.platform")) {
            Class<?> clazz = Class.forName(bd.getBeanClassName());
            if (!be08Merged && ("CoreNotificationEventListener".equals(clazz.getSimpleName())
                    || "MarketplaceOrderPaymentListener".equals(clazz.getSimpleName()))) {
                continue;
            }
            String module = extractTopLevelModule(clazz.getPackageName());
            if ("aiassistant".equals(module)) {
                continue;
            }
            for (Method method : clazz.getDeclaredMethods()) {
                if (method.isAnnotationPresent(ApplicationModuleListener.class) && method.getParameterCount() == 1) {
                    String eventName = method.getParameterTypes()[0].getName();
                    String key = module + "::" + eventName;
                    String handlerSignature = clazz.getSimpleName() + "#" + method.getName();
                    assertThat(seenModuleEventPairs)
                            .as("Module '%s' must not register duplicate @ApplicationModuleListener for %s", module, eventName)
                            .doesNotContainKey(key);
                    seenModuleEventPairs.put(key, handlerSignature);
                }
            }
        }
    }

    private static boolean isClassPresent(String className) {
        try {
            Class.forName(className);
            return true;
        } catch (ClassNotFoundException ex) {
            return false;
        }
    }

    @ArchTest
    static final ArchRule no_module_may_depend_on_admin = noClasses()
            .that().resideOutsideOfPackage("..admin..")
            .should().dependOnClassesThat().resideInAPackage("..admin..")
            .because("Module admin nằm ở đỉnh DAG (Tier 5); cấu hình hệ thống phải đọc qua PlatformConfigFacade.");

    @ArchTest
    static final ArchRule module_internals_must_not_be_accessed_across_modules = classes()
            .that().resideInAnyPackage("..repository..", "..domain..", "..service..")
            .should(onlyBeAccessedWithinOwningModuleOrCommonKernel())
            .because("Không module nào được phép truy cập trực tiếp repository/domain/service của module khác (Nguyên tắc 1).");

    @ArchTest
    static final ArchRule only_payment_module_can_mutate_wallets_and_ledger = classes()
            .that().resideInAPackage("..payment.repository..")
            .or().resideInAPackage("..payment.domain..")
            .should().onlyBeAccessed().byClassesThat()
            .resideInAPackage("..payment..")
            .because("Mọi thay đổi tiền tệ bắt buộc phải đi qua sổ cái của module payment (Nguyên tắc 5).");

    @ArchTest
    static final ArchRule lab_owner_controllers_must_enforce_preauthorize_guard = methods()
            .that().arePublic()
            .and().areDeclaredInClassesThat(isLabScopedController())
            .should().beAnnotatedWith(PreAuthorize.class)
            .orShould().beDeclaredInClassesThat().areAnnotatedWith(PreAuthorize.class)
            .because("Mọi truy vấn của Lab Owner / Lab Member phải được bảo vệ bởi @PreAuthorize theo labId (Nguyên tắc 6).");

    @ArchTest
    static final ArchRule admin_controllers_must_enforce_preauthorize_guard = methods()
            .that().arePublic()
            .and().areDeclaredInClassesThat().resideInAPackage("..admin.controller..")
            .and().areDeclaredInClassesThat().areAnnotatedWith(RestController.class)
            .should().beAnnotatedWith(PreAuthorize.class)
            .orShould().beDeclaredInClassesThat().areAnnotatedWith(PreAuthorize.class)
            .because("Mọi endpoint trong module admin phải được bảo vệ bởi @PreAuthorize.");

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
