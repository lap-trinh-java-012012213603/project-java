package com.analoghub.platform.community.service;

import com.analoghub.platform.common.dto.PageResponse;
import com.analoghub.platform.common.storage.StorageService;
import com.analoghub.platform.community.domain.ArticleCategory;
import com.analoghub.platform.community.domain.ArticleStatus;
import com.analoghub.platform.community.domain.CommentTargetType;
import com.analoghub.platform.community.domain.ExpertArticle;
import com.analoghub.platform.community.domain.ReactionTargetType;
import com.analoghub.platform.community.domain.ReactionType;
import com.analoghub.platform.community.dto.ExpertArticleDetailResponse;
import com.analoghub.platform.community.dto.ExpertArticleSummaryResponse;
import com.analoghub.platform.community.repository.CommunityCommentRepository;
import com.analoghub.platform.community.repository.CommunityReactionRepository;
import com.analoghub.platform.community.repository.ExpertArticleRepository;
import com.analoghub.platform.iam.dto.AccountStatus;
import com.analoghub.platform.iam.dto.AuthProvider;
import com.analoghub.platform.iam.dto.RoleCode;
import com.analoghub.platform.iam.dto.UserSummaryDto;
import com.analoghub.platform.iam.facade.IamFacade;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ExpertArticleServiceTest {

    @Mock
    private ExpertArticleRepository articleRepository;
    @Mock
    private CommunityCommentRepository commentRepository;
    @Mock
    private CommunityReactionRepository reactionRepository;
    @Mock
    private IamFacade iamFacade;
    @Mock
    private StorageService storageService;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    private ExpertArticleService service;

    @BeforeEach
    void setUp() {
        service = new ExpertArticleService(
                articleRepository,
                commentRepository,
                reactionRepository,
                iamFacade,
                storageService,
                eventPublisher
        );
    }

    @Test
    void listArticles_extractsCoverImageAndStripsMarkdownImageFromExcerptAndPopulatesStats() {
        UUID articleId = UUID.fromString("f1000001-0000-4000-8000-000000000001");
        UUID authorId = UUID.fromString("a0000001-0000-4000-8000-000000000004");
        String imageUrl = "http://localhost:9000/analoghub-media/public/community/seed/comm-001.jpg";

        ExpertArticle article = ExpertArticle.builder()
                .authorExpertId(authorId)
                .slug("kodak-portra-400-review")
                .title("Đánh giá chi tiết Kodak Portra 400")
                .contentMarkdown("# Đánh giá chi tiết Kodak Portra 400\n\nDải latitude rộng.\n\n![Portra 400](" + imageUrl + ")\n\nMàu da tự nhiên.")
                .category(ArticleCategory.FILM_REVIEW)
                .status(ArticleStatus.PUBLISHED)
                .approvedForRag(true)
                .build();
        article.setId(articleId);

        UserSummaryDto authorDto = new UserSummaryDto(
                authorId,
                "chuyengia@analoghub.vn",
                "+84901000104",
                "Phạm Thanh Tùng",
                "public/avatars/seed/avatar-004.jpg",
                AccountStatus.ACTIVE,
                AuthProvider.LOCAL,
                Set.of(RoleCode.EXPERT),
                Map.of(),
                Instant.now()
        );

        when(articleRepository.searchPublishedArticles(
                eq(ArticleStatus.PUBLISHED), any(), any(), eq(""), any(Pageable.class)
        )).thenReturn(new PageImpl<>(List.of(article)));
        when(iamFacade.findUsersByIds(Set.of(authorId))).thenReturn(Map.of(authorId, authorDto));
        when(storageService.resolveReadUrl("public/avatars/seed/avatar-004.jpg"))
                .thenReturn("http://localhost:9000/analoghub-media/public/avatars/seed/avatar-004.jpg");
        when(reactionRepository.countByTargetTypeAndTargetIdAndReactionType(
                ReactionTargetType.EXPERT_ARTICLE, articleId, ReactionType.LIKE)).thenReturn(3L);
        when(reactionRepository.countByTargetTypeAndTargetIdAndReactionType(
                ReactionTargetType.EXPERT_ARTICLE, articleId, ReactionType.BOOKMARK)).thenReturn(1L);
        when(commentRepository.countByTargetTypeAndTargetIdAndDeletedAtIsNull(
                CommentTargetType.EXPERT_ARTICLE, articleId)).thenReturn(2L);

        PageResponse<ExpertArticleSummaryResponse> result = service.listArticles(null, null, null, 0, 9);

        assertThat(result.item()).hasSize(1);
        ExpertArticleSummaryResponse summary = result.item().getFirst();
        assertThat(summary.coverImageUrl()).isEqualTo(imageUrl);
        assertThat(summary.excerpt()).doesNotContain("![").doesNotContain(imageUrl);
        assertThat(summary.excerpt()).contains("Dải latitude rộng").contains("Màu da tự nhiên");
        assertThat(summary.likeCount()).isEqualTo(3L);
        assertThat(summary.bookmarkCount()).isEqualTo(1L);
        assertThat(summary.commentCount()).isEqualTo(2L);
    }

    @Test
    void extractFirstImageUrl_supportsMarkdownHtmlPublicKeyAndRejectsUnsafeSchemes() {
        when(storageService.resolveReadUrl("public/community/cover-1.jpg"))
                .thenReturn("http://localhost:9000/analoghub-media/public/community/cover-1.jpg");

        assertThat(service.extractFirstImageUrl("Text\n![Alt text](https://cdn.example.com/a.jpg \"Title\")"))
                .isEqualTo("https://cdn.example.com/a.jpg");
        assertThat(service.extractFirstImageUrl("Text <img class=\"x\" src=\"http://localhost:9000/a.jpg\" />"))
                .isEqualTo("http://localhost:9000/a.jpg");
        assertThat(service.extractFirstImageUrl("![Relative](public/community/cover-1.jpg)"))
                .isEqualTo("http://localhost:9000/analoghub-media/public/community/cover-1.jpg");
        assertThat(service.extractFirstImageUrl("![Bad](javascript:alert(1))")).isNull();
        assertThat(service.extractFirstImageUrl("# No images here\nPlain markdown.")).isNull();
    }

    @Test
    void getArticleDetail_keepsCoverImageNullAndPopulatesRealStats() {
        UUID articleId = UUID.fromString("f1000001-0000-4000-8000-000000000002");
        UUID authorId = UUID.fromString("a0000001-0000-4000-8000-000000000004");
        UUID viewerId = UUID.fromString("a0000001-0000-4000-8000-000000000001");

        ExpertArticle article = ExpertArticle.builder()
                .authorExpertId(authorId)
                .slug("kodak-gold-200")
                .title("Kodak Gold 200")
                .contentMarkdown("![Gold](http://localhost:9000/analoghub-media/public/community/seed/comm-002.jpg)")
                .category(ArticleCategory.FILM_REVIEW)
                .status(ArticleStatus.PUBLISHED)
                .approvedForRag(true)
                .build();
        article.setId(articleId);

        when(articleRepository.findBySlugAndDeletedAtIsNull("kodak-gold-200")).thenReturn(Optional.of(article));
        when(iamFacade.findUserById(authorId)).thenReturn(Optional.empty());
        when(reactionRepository.countByTargetTypeAndTargetIdAndReactionType(
                ReactionTargetType.EXPERT_ARTICLE, articleId, ReactionType.LIKE)).thenReturn(5L);
        when(reactionRepository.countByTargetTypeAndTargetIdAndReactionType(
                ReactionTargetType.EXPERT_ARTICLE, articleId, ReactionType.BOOKMARK)).thenReturn(2L);
        when(commentRepository.countByTargetTypeAndTargetIdAndDeletedAtIsNull(
                CommentTargetType.EXPERT_ARTICLE, articleId)).thenReturn(4L);
        when(reactionRepository.existsByTargetTypeAndTargetIdAndUserIdAndReactionType(
                ReactionTargetType.EXPERT_ARTICLE, articleId, viewerId, ReactionType.LIKE)).thenReturn(true);
        when(reactionRepository.existsByTargetTypeAndTargetIdAndUserIdAndReactionType(
                ReactionTargetType.EXPERT_ARTICLE, articleId, viewerId, ReactionType.BOOKMARK)).thenReturn(false);

        ExpertArticleDetailResponse detail = service.getArticleDetail(viewerId, false, "kodak-gold-200");

        assertThat(detail.coverImageUrl()).isNull();
        assertThat(detail.stats().likeCount()).isEqualTo(5L);
        assertThat(detail.stats().bookmarkCount()).isEqualTo(2L);
        assertThat(detail.stats().commentCount()).isEqualTo(4L);
        assertThat(detail.stats().likedByMe()).isTrue();
        assertThat(detail.stats().bookmarkedByMe()).isFalse();
    }
}
