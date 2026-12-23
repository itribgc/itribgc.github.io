---
layout: page
title: 文章列表
slug: example
description: 這裡收錄守夜人桌遊社的活動紀錄、例會花絮與網站教學。文章依年份由新到舊排列，點選任一篇就能閱讀全文、按讚或留言。
sitemap: false
---

<link rel="stylesheet" href="/news/archive.css?v=eng1">
<section class="article-archive" aria-label="歷年文章">
  <div data-archive-list>
    {% assign articles = site.categories[page.slug] %}
    {% assign files = site.static_files | map: "path" %}
    {% for post in articles %}
      {% assign year = post.date | date: "%Y" %}
      {% if year != last_year %}
        {% unless forloop.first %}</ul>{% endunless %}
        <h2 id="y-{{ year }}">{{ year }}</h2>
        <ul>
        {% assign last_year = year %}
      {% endif %}
      {% assign base = post.image.path | split: "/" | last | split: "." | first %}
      {% assign cover = "/assets/img/news-archive/cover-" | append: base | append: ".webp" %}
      {% unless files contains cover %}{% assign cover = post.image.path %}{% endunless %}
      {% include article-row.html post=post cover=cover %}
      {% if forloop.last %}</ul>{% endif %}
    {% endfor %}
  </div>
  <template data-archive-row>{% include article-row.html %}</template>
</section>
<script type="module" src="/news/archive.mjs?v=rows1"></script>
