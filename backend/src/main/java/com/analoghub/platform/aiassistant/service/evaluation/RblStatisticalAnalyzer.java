package com.analoghub.platform.aiassistant.service.evaluation;

import lombok.Builder;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;

/**
 * Statistical significance analyzer for RBL benchmarks:
 * 1. Paired Bootstrap Resampling (95% Confidence Interval)
 * 2. Two-sided Wilcoxon Signed-Rank Test with tie-rank correction
 * 3. Percentile latency (P95) & mean helpers
 */
@Component
public class RblStatisticalAnalyzer {

    public static final int DEFAULT_BOOTSTRAP_ITERATIONS = 2000;
    private static final long DETERMINISTIC_SEED = 42L;

    @Builder
    public record PairedSignificanceResult(
            String baselineModel,
            double meanDelta,
            String formattedDelta,
            double relativeImprovementPct,
            double wilcoxonPValue,
            boolean isStatisticallySignificant,
            List<Double> bootstrapConfidenceInterval95
    ) {
        public Map<String, Object> toMap() {
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("baselineModel", baselineModel);
            map.put("meanDelta", round4(meanDelta));
            map.put("formattedDelta", formattedDelta);
            map.put("relativeImprovementPct", round2(relativeImprovementPct));
            map.put("wilcoxonPValue", round6(wilcoxonPValue));
            map.put("isStatisticallySignificant", isStatisticallySignificant);
            map.put("bootstrapConfidenceInterval95", bootstrapConfidenceInterval95);
            return map;
        }
    }

    public PairedSignificanceResult evaluatePairedSignificance(
            String baselineModel,
            double[] candidateScores,
            double[] baselineScores
    ) {
        return evaluatePairedSignificance(baselineModel, candidateScores, baselineScores, DEFAULT_BOOTSTRAP_ITERATIONS);
    }

    public PairedSignificanceResult evaluatePairedSignificance(
            String baselineModel,
            double[] candidateScores,
            double[] baselineScores,
            int bootstrapIterations
    ) {
        if (candidateScores == null || baselineScores == null
                || candidateScores.length == 0
                || candidateScores.length != baselineScores.length) {
            return PairedSignificanceResult.builder()
                    .baselineModel(baselineModel)
                    .meanDelta(0.0)
                    .formattedDelta("+0.000")
                    .relativeImprovementPct(0.0)
                    .wilcoxonPValue(1.0)
                    .isStatisticallySignificant(false)
                    .bootstrapConfidenceInterval95(List.of(0.0, 0.0))
                    .build();
        }

        int n = candidateScores.length;
        double[] deltas = new double[n];
        double sumCandidate = 0.0;
        double sumBaseline = 0.0;
        for (int i = 0; i < n; i++) {
            deltas[i] = candidateScores[i] - baselineScores[i];
            sumCandidate += candidateScores[i];
            sumBaseline += baselineScores[i];
        }

        double meanBaseline = sumBaseline / n;
        double meanCandidate = sumCandidate / n;
        double meanDelta = meanCandidate - meanBaseline;
        double relativePct = Math.abs(meanBaseline) > 1e-9
                ? (meanDelta / meanBaseline) * 100.0
                : (meanDelta > 0 ? 100.0 : 0.0);

        int iterations = Math.max(200, bootstrapIterations);
        double[] bootstrapMeans = new double[iterations];
        Random rng = new Random(DETERMINISTIC_SEED);
        for (int b = 0; b < iterations; b++) {
            double sum = 0.0;
            for (int i = 0; i < n; i++) {
                sum += deltas[rng.nextInt(n)];
            }
            bootstrapMeans[b] = sum / n;
        }
        Arrays.sort(bootstrapMeans);
        double ciLow = bootstrapMeans[(int) Math.floor(0.025 * (iterations - 1))];
        double ciHigh = bootstrapMeans[(int) Math.ceil(0.975 * (iterations - 1))];

        double pValue = computeWilcoxonSignedRankPValue(deltas);
        boolean ciExcludesZero = (ciLow > 0.0 && ciHigh > 0.0) || (ciLow < 0.0 && ciHigh < 0.0);
        boolean significant = pValue < 0.05 && ciExcludesZero;

        String sign = meanDelta >= 0 ? "+" : "";
        return PairedSignificanceResult.builder()
                .baselineModel(baselineModel)
                .meanDelta(round4(meanDelta))
                .formattedDelta(sign + String.format(Locale.ROOT, "%.3f", meanDelta))
                .relativeImprovementPct(round2(relativePct))
                .wilcoxonPValue(round6(pValue))
                .isStatisticallySignificant(significant)
                .bootstrapConfidenceInterval95(List.of(round4(ciLow), round4(ciHigh)))
                .build();
    }

    /**
     * Computes two-sided Wilcoxon signed-rank test p-value using normal approximation
     * with mid-rank tie averaging and tie variance adjustment.
     */
    public double computeWilcoxonSignedRankPValue(double[] pairedDeltas) {
        if (pairedDeltas == null || pairedDeltas.length == 0) {
            return 1.0;
        }

        List<Double> nonZeroAbs = new ArrayList<>();
        List<Integer> signs = new ArrayList<>();
        for (double d : pairedDeltas) {
            if (Math.abs(d) > 1e-9) {
                nonZeroAbs.add(Math.abs(d));
                signs.add(d > 0 ? 1 : -1);
            }
        }

        int m = nonZeroAbs.size();
        if (m < 2) {
            return 1.0;
        }

        Integer[] order = new Integer[m];
        for (int i = 0; i < m; i++) {
            order[i] = i;
        }
        Arrays.sort(order, (a, b) -> Double.compare(nonZeroAbs.get(a), nonZeroAbs.get(b)));

        double[] ranks = new double[m];
        double tieCorrectionSum = 0.0;
        int i = 0;
        while (i < m) {
            int j = i + 1;
            while (j < m && Math.abs(nonZeroAbs.get(order[j]) - nonZeroAbs.get(order[i])) <= 1e-9) {
                j++;
            }
            int tieCount = j - i;
            double avgRank = (i + 1 + j) / 2.0;
            for (int k = i; k < j; k++) {
                ranks[order[k]] = avgRank;
            }
            if (tieCount > 1) {
                tieCorrectionSum += (Math.pow(tieCount, 3) - tieCount);
            }
            i = j;
        }

        double wPlus = 0.0;
        double wMinus = 0.0;
        for (int k = 0; k < m; k++) {
            if (signs.get(k) > 0) {
                wPlus += ranks[k];
            } else {
                wMinus += ranks[k];
            }
        }

        double meanW = m * (m + 1.0) / 4.0;
        double varianceW = (m * (m + 1.0) * (2.0 * m + 1.0) / 24.0) - (tieCorrectionSum / 48.0);
        if (varianceW <= 1e-12) {
            return 1.0;
        }

        double wStat = Math.min(wPlus, wMinus);
        double numerator = Math.max(0.0, Math.abs(wStat - meanW) - 0.5);
        double z = numerator / Math.sqrt(varianceW);
        double p = 2.0 * (1.0 - standardNormalCdf(z));
        return Math.max(1e-6, Math.min(1.0, p));
    }

    public static double percentile95(List<Double> values) {
        if (values == null || values.isEmpty()) {
            return 0.0;
        }
        List<Double> sorted = new ArrayList<>(values);
        Collections.sort(sorted);
        int idx = (int) Math.ceil(0.95 * sorted.size()) - 1;
        idx = Math.max(0, Math.min(sorted.size() - 1, idx));
        return round2(sorted.get(idx));
    }

    public static double mean(List<Double> values) {
        if (values == null || values.isEmpty()) {
            return 0.0;
        }
        double sum = 0.0;
        for (double v : values) {
            sum += v;
        }
        return sum / values.size();
    }

    private static double standardNormalCdf(double x) {
        return 0.5 * (1.0 + erf(x / Math.sqrt(2.0)));
    }

    private static double erf(double z) {
        double t = 1.0 / (1.0 + 0.3275911 * Math.abs(z));
        double ans = 1.0 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t
                - 0.284496736) * t + 0.254829592) * t) * Math.exp(-z * z);
        return z >= 0 ? ans : -ans;
    }

    public static double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    public static double round4(double v) {
        return Math.round(v * 10000.0) / 10000.0;
    }

    public static double round6(double v) {
        return Math.round(v * 1000000.0) / 1000000.0;
    }
}
