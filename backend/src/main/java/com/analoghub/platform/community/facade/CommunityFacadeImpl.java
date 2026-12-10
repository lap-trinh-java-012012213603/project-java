package com.analoghub.platform.community.facade;

import com.analoghub.platform.community.domain.ArticleStatus;
import com.analoghub.platform.community.domain.CommunityReaction;
import com.analoghub.platform.community.domain.DiscussionPost;
import com.analoghub.platform.community.domain.ExpertArticle;
import com.analoghub.platform.community.domain.ModerationStatus;
import com.analoghub.platform.community.domain.ReactionTargetType;
import com.analoghub.platform.community.domain.ReactionType;
import com.analoghub.platform.community.repository.CommunityReactionRepository;
import com.analoghub.platform.community.repository.DiscussionPostRepository;
import com.analoghub.platform.community.repository.ExpertArticleRepository;
import com.analoghub.platform.iam.facade.IamFacade;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class CommunityFacadeImpl implements CommunityFacade {

    private static final double NEUTRAL_COMMUNITY_PRIOR = 0.50;

    private final DiscussionPostRepository discussionPostRepository;
    private final ExpertArticleRepository expertArticleRepository;
    private final CommunityReactionRepository reactionRepository;
    private final IamFacade iamFacade;

    @Override
    @Transactional(readOnly = true)
    public LabCommunitySignalDto getCommunitySignalForLab(
            LabSignalTarget target,
            Map<String, Object> viewerStylePreferences
    ) {
        if (target == null || target.labId() == null) {
            return new LabCommunitySignalDto(null, "", 0, 0, 0, NEUTRAL_COMMUNITY_PRIOR, List.of());
        }
        Map<UUID, LabCommunitySignalDto> map = getCommunitySignalsForLabs(List.of(target), viewerStylePreferences);
        return map.getOrDefault(
                target.labId(),
                new LabCommunitySignalDto(target.labId(), target.slug(), 0, 0, 0, NEUTRAL_COMMUNITY_PRIOR, List.of())
        );
    }

    @Override
    @Transactional(readOnly = true)
    public Map<UUID, LabCommunitySignalDto> getCommunitySignalsForLabs(
            List<LabSignalTarget> targets,
            Map<String, Object> viewerStylePreferences
    ) {
        if (targets == null || targets.isEmpty()) {
            return Map.of();
        }

        List<DiscussionPost> activeDiscussions = safeLoadApprovedDiscussions();
        List<ExpertArticle> publishedArticles = safeLoadPublishedArticles();
        List<CommunityReaction> allReactions = safeLoadReactions();

        Map<String, List<CommunityReaction>> reactionsByTarget = new HashMap<>();
        for (CommunityReaction reaction : allReactions) {
            if (reaction == null || reaction.getTargetType() == null || reaction.getTargetId() == null) {
                continue;
            }
            String key = reaction.getTargetType().name() + ":" + reaction.getTargetId();
            reactionsByTarget.computeIfAbsent(key, ignored -> new ArrayList<>()).add(reaction);
        }

        Set<String> viewerStyleTags = extractStyleTokens(viewerStylePreferences);
        Map<UUID, Boolean> userStyleMatchCache = new HashMap<>();

        boolean hasAnyCommunityContent = !activeDiscussions.isEmpty() || !publishedArticles.isEmpty();

        Map<UUID, LabCommunitySignalDto> result = new LinkedHashMap<>();
        for (LabSignalTarget target : targets) {
            if (target == null || target.labId() == null) {
                continue;
            }
            if (!hasAnyCommunityContent) {
                result.put(target.labId(), new LabCommunitySignalDto(
                        target.labId(),
                        target.slug() != null ? target.slug() : "",
                        0,
                        0,
                        0,
                        NEUTRAL_COMMUNITY_PRIOR,
                        List.of()
                ));
                continue;
            }

            List<String> labNameAliases = buildLabAliases(target);
            List<String> techTokens = buildTechTokens(target);

            int highRatedMentions = 0;
            int styleReactions = 0;
            int styleBookmarks = 0;
            double weightedEndorsement = 0.0;
            Set<String> matchedTopics = new LinkedHashSet<>();

            for (DiscussionPost post : activeDiscussions) {
                String foldedText = fold(post.getTitle() + " " + post.getBodyMarkdown());
                boolean directLabMention = containsAny(foldedText, labNameAliases);
                int techMatches = countMatches(foldedText, techTokens);
                if (!directLabMention && techMatches < 2) {
                    continue;
                }

                List<CommunityReaction> postReactions = reactionsByTarget.getOrDefault(
                        ReactionTargetType.DISCUSSION_POST.name() + ":" + post.getId(),
                        List.of()
                );

                int postHelpfulOrLikes = 0;
                int postBookmarks = 0;
                for (CommunityReaction r : postReactions) {
                    boolean stylePeer = isStyleMatchedPeer(r.getUserId(), viewerStyleTags, userStyleMatchCache);
                    double peerMultiplier = stylePeer ? 1.6 : 1.0;
                    if (r.getReactionType() == ReactionType.BOOKMARK) {
                        postBookmarks++;
                        if (stylePeer) {
                            styleBookmarks++;
                        }
                        weightedEndorsement += 0.85 * peerMultiplier;
                    } else if (r.getReactionType() == ReactionType.HELPFUL || r.getReactionType() == ReactionType.LIKE) {
                        postHelpfulOrLikes++;
                        if (stylePeer) {
                            styleReactions++;
                        }
                        weightedEndorsement += 0.55 * peerMultiplier;
                    }
                }

                boolean hasAcceptedAnswer = post.getAcceptedAnswerCommentId() != null;
                if (directLabMention || postHelpfulOrLikes + postBookmarks >= 1 || hasAcceptedAnswer) {
                    highRatedMentions++;
                    weightedEndorsement += directLabMention ? 1.50 : 0.75;
                    if (hasAcceptedAnswer) {
                        weightedEndorsement += 0.45;
                    }
                    if (post.getTitle() != null && !post.getTitle().isBlank() && matchedTopics.size() < 3) {
                        matchedTopics.add(post.getTitle().trim());
                    }
                }
            }

            for (ExpertArticle article : publishedArticles) {
                String foldedText = fold(article.getTitle() + " " + article.getContentMarkdown());
                boolean directLabMention = containsAny(foldedText, labNameAliases);
                int techMatches = countMatches(foldedText, techTokens);
                if (!directLabMention && techMatches < 2) {
                    continue;
                }

                List<CommunityReaction> articleReactions = reactionsByTarget.getOrDefault(
                        ReactionTargetType.EXPERT_ARTICLE.name() + ":" + article.getId(),
                        List.of()
                );

                highRatedMentions++;
                weightedEndorsement += directLabMention ? 1.40 : 0.65;
                for (CommunityReaction r : articleReactions) {
                    boolean stylePeer = isStyleMatchedPeer(r.getUserId(), viewerStyleTags, userStyleMatchCache);
                    double peerMultiplier = stylePeer ? 1.5 : 1.0;
                    if (r.getReactionType() == ReactionType.BOOKMARK) {
                        if (stylePeer) {
                            styleBookmarks++;
                        }
                        weightedEndorsement += 0.80 * peerMultiplier;
                    } else {
                        if (stylePeer) {
                            styleReactions++;
                        }
                        weightedEndorsement += 0.45 * peerMultiplier;
                    }
                }
                if (article.getTitle() != null && !article.getTitle().isBlank() && matchedTopics.size() < 3) {
                    matchedTopics.add(article.getTitle().trim());
                }
            }

            double normalizedScore = weightedEndorsement <= 0.0
                    ? 0.35
                    : Math.min(1.0, 0.35 + 0.65 * (1.0 - Math.exp(-weightedEndorsement / 4.5)));

            result.put(target.labId(), new LabCommunitySignalDto(
                    target.labId(),
                    target.slug() != null ? target.slug() : "",
                    highRatedMentions,
                    styleReactions,
                    styleBookmarks,
                    Math.round(normalizedScore * 1000.0) / 1000.0,
                    List.copyOf(matchedTopics)
            ));
        }
        return result;
    }

    private boolean isStyleMatchedPeer(UUID reactorUserId, Set<String> viewerStyleTags, Map<UUID, Boolean> cache) {
        if (reactorUserId == null) {
            return false;
        }
        if (viewerStyleTags.isEmpty()) {
            return true;
        }
        return cache.computeIfAbsent(reactorUserId, uid -> {
            try {
                Map<String, Object> peerPrefs = iamFacade != null ? iamFacade.getUserStylePreferences(uid) : Map.of();
                Set<String> peerTags = extractStyleTokens(peerPrefs);
                if (peerTags.isEmpty()) {
                    return false;
                }
                for (String t : viewerStyleTags) {
                    if (peerTags.contains(t)) {
                        return true;
                    }
                }
                return false;
            } catch (Exception ex) {
                return false;
            }
        });
    }

    private List<DiscussionPost> safeLoadApprovedDiscussions() {
        try {
            List<DiscussionPost> all = discussionPostRepository.findAll();
            if (all == null) {
                return List.of();
            }
            return all.stream()
                    .filter(p -> p != null
                            && p.getDeletedAt() == null
                            && p.getModerationStatus() == ModerationStatus.APPROVED)
                    .toList();
        } catch (Exception ex) {
            return List.of();
        }
    }

    private List<ExpertArticle> safeLoadPublishedArticles() {
        try {
            List<ExpertArticle> all = expertArticleRepository.findAll();
            if (all == null) {
                return List.of();
            }
            return all.stream()
                    .filter(a -> a != null
                            && a.getDeletedAt() == null
                            && a.getStatus() == ArticleStatus.PUBLISHED)
                    .toList();
        } catch (Exception ex) {
            return List.of();
        }
    }

    private List<CommunityReaction> safeLoadReactions() {
        try {
            List<CommunityReaction> all = reactionRepository.findAll();
            return all != null ? all : List.of();
        } catch (Exception ex) {
            return List.of();
        }
    }

    private static List<String> buildLabAliases(LabSignalTarget target) {
        List<String> aliases = new ArrayList<>();
        if (target.slug() != null && !target.slug().isBlank()) {
            aliases.add(fold(target.slug()));
            aliases.add(fold(target.slug().replace('-', ' ')));
        }
        if (target.name() != null && !target.name().isBlank()) {
            aliases.add(fold(target.name()));
        }
        return aliases;
    }

    private static List<String> buildTechTokens(LabSignalTarget target) {
        List<String> tokens = new ArrayList<>();
        if (target.supportedProcesses() != null) {
            for (String p : target.supportedProcesses()) {
                if (p != null && !p.isBlank()) {
                    tokens.add(fold(p.replace("-", "")));
                }
            }
        }
        if (target.scannerModels() != null) {
            for (String s : target.scannerModels()) {
                if (s != null && !s.isBlank()) {
                    String folded = fold(s.replace('_', ' '));
                    tokens.add(folded);
                    if (folded.contains("noritsu")) {
                        tokens.add("noritsu");
                    }
                    if (folded.contains("frontier")) {
                        tokens.add("frontier");
                    }
                }
            }
        }
        return tokens;
    }

    private static Set<String> extractStyleTokens(Map<String, Object> prefs) {
        if (prefs == null || prefs.isEmpty()) {
            return Set.of();
        }
        Set<String> tokens = new LinkedHashSet<>();
        for (Object val : prefs.values()) {
            if (val == null) {
                continue;
            }
            String text = fold(String.valueOf(val));
            for (String part : text.split("[^a-z0-9]+")) {
                if (part.length() >= 2) {
                    tokens.add(part);
                }
            }
        }
        return tokens;
    }

    private static boolean containsAny(String text, List<String> needles) {
        for (String n : needles) {
            if (n != null && !n.isBlank() && text.contains(n)) {
                return true;
            }
        }
        return false;
    }

    private static int countMatches(String text, List<String> tokens) {
        int count = 0;
        for (String t : tokens) {
            if (t != null && !t.isBlank() && text.contains(t)) {
                count++;
            }
        }
        return count;
    }

    private static String fold(String raw) {
        if (raw == null) {
            return "";
        }
        String replaced = raw.replace('đ', 'd').replace('Đ', 'D');
        return Normalizer.normalize(replaced, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("\\s+", " ")
                .trim();
    }
}
