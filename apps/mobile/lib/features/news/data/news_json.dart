import '../../../core/media/app_image.dart';
import '../domain/article.dart';

/// Mapping from the app API's `Article`, `ArticleBlock`, `ArticleAuthor`
/// and `ArticleComment`. List items may omit the body, directives and
/// keywords; they read as empty.
abstract final class NewsJson {
  static Article article(Map<String, dynamic> json) => Article(
    id: json['id']?.toString() ?? '',
    topic: NewsTopic.fromWire(json['topic'] as String?),
    category: _string(json['category']),
    title: _string(json['title']),
    summary: _string(json['summary']),
    source: _string(json['source']),
    teaser: _string(json['teaser']),
    readMinutes: _int(json['read_minutes']),
    publishedAt: _dateTime(json['published_at']),
    image: AppImage.fromUrl(json['image_url'] as String?),
    imageCaption: _optional(json['image_caption']),
    breaking: json['breaking'] == true,
    labels: _strings(json['labels']),
    author: switch (json['author']) {
      final Map<String, dynamic> a => ArticleAuthor(
        name: _string(a['name']),
        role: _string(a['role']),
        photo: AppImage.fromUrl(a['photo_url'] as String?),
        verified: a['verified'] == true,
      ),
      _ => null,
    },
    directives: _strings(json['directives']),
    body: [
      if (json['body'] case final List<dynamic> blocks)
        for (final b in blocks.whereType<Map<String, dynamic>>()) ?_block(b),
    ],
    keywords: _strings(json['keywords']),
    saved: json['saved'] == true,
    likeCount: _int(json['like_count']),
    liked: json['liked'] == true,
    commentCount: _int(json['comment_count']),
  );

  static ArticleComment comment(Map<String, dynamic> json) => ArticleComment(
    id: json['id']?.toString() ?? '',
    articleId: json['article_id']?.toString() ?? '',
    authorName: _string(json['author_name']),
    authorHeadline: _optional(json['author_headline']),
    authorAvatar: AppImage.fromUrl(json['author_avatar_url'] as String?),
    text: _string(json['text']),
    createdAt: _dateTime(json['created_at']),
    mine: json['mine'] == true,
  );

  /// Unknown block types are skipped so a newer body still renders.
  static ArticleBlock? _block(Map<String, dynamic> json) =>
      switch ((json['type'] as String?)?.toUpperCase()) {
        'PARAGRAPH' => ArticleParagraph(_string(json['text'])),
        'QUOTE' => ArticleQuote(
          text: _string(json['text']),
          attribution: _string(json['attribution']),
        ),
        'NOTICE' => ArticleNotice(
          title: _string(json['title']),
          text: _string(json['text']),
        ),
        _ => null,
      };

  static DateTime _dateTime(Object? value) =>
      (value is String ? DateTime.tryParse(value)?.toLocal() : null) ??
      DateTime.now();

  static String _string(Object? value) => value is String ? value : '';

  static String? _optional(Object? value) =>
      value is String && value.trim().isNotEmpty ? value : null;

  static int _int(Object? value) => value is num ? value.toInt() : 0;

  static List<String> _strings(Object? list) => [
    if (list is List)
      for (final s in list)
        if (s is String) s,
  ];
}
