---
layout: page
title: 守夜人-桌遊社
description: >
  這是工研院院內社團"守夜人-桌遊社"的單一通道網頁，供社員進行電子刊物了解以及最新活動等功能查閱。
last_modified_at: 2018-08-03
no_link_title: false
no_excerpt: false
hide_image: false
cover: true
permalink: /home/
---

{% assign blog_posts = site.posts | where_exp: "post", "post.name contains '-blog.md'" | sort: "date" | reverse %}
{% assign newsletter_posts = site.posts | where_exp: "post", "post.name contains 'newsletter'" | sort: "date" | reverse %}
{% assign latest_newsletter = newsletter_posts | first %}

<link rel="stylesheet" href="/news/home-carousel.css?v=swipe1">
<style>
.member-bar {
  width: 100%;
  max-width: 1100px;
  margin: 0 auto 1rem;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 12px;
}

.member-email {
  font-size: 0.95rem;
  color: #aaa;
}

.logout-btn {
  background: #ef4444;
  color: #fff;
  border: none;
  padding: 10px 16px;
  border-radius: 10px;
  cursor: pointer;
}

.home-carousel {
  position: relative;
  width: 100%;
  max-width: 1100px;
  margin: 0 auto 2rem;
  overflow: hidden;
  border-radius: 16px;
}

.carousel-track {
  position: relative;
  height: 360px;
}

.carousel-slide {
  position: absolute;
  inset: 0;
  opacity: 0;
  pointer-events: none;
}

.carousel-slide.active {
  opacity: 1;
  pointer-events: auto;
}

.carousel-slide a {
  display: block;
  height: 100%;
}

.carousel-slide img {
  width: 100%;
  height: 360px;
  object-fit: cover;
  display: block;
}

.carousel-caption {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 20px 24px 36px;
  color: white;
  background: linear-gradient(to top, rgba(0,0,0,0.75), rgba(0,0,0,0));
}

.carousel-caption span {
  font-size: 14px;
  opacity: 0.9;
}

.carousel-caption h3 {
  margin: 6px 0 0;
  font-size: 24px;
  line-height: 1.3;
  color: white;
}

.home-carousel-dots {
  position: absolute;
  bottom: 6px;
  right: 16px;
  z-index: 4;
}
</style>

<div class="member-bar">
  <span class="member-email" id="memberEmail"></span>
  <button class="logout-btn" onclick="logoutMember()">登出</button>
</div>


<div class="home-carousel" id="carousel" role="region" aria-label="精選文章" aria-roledescription="輪播">
  <div class="carousel-track home-carousel-track">

    {% for post in blog_posts limit:3 %}
      {% assign filename = post.name | remove: ".md" %}
      <div class="carousel-slide">
        <a href="{{ post.url | relative_url }}">
          <img src="/assets/img/blog/{{ filename }}-titleImg.png" alt="{{ post.title }}">
          <div class="carousel-caption">
            <span>最新文章</span>
            <h3>{{ post.title }}</h3>
          </div>
        </a>
      </div>
    {% endfor %}

    {% if latest_newsletter %}
      {% assign newsletter_filename = latest_newsletter.name | remove: ".md" %}
      <div class="carousel-slide">
        <a href="{{ latest_newsletter.url | relative_url }}">
          <img src="/assets/img/blog/{{ newsletter_filename }}-titleImg.png" alt="{{ latest_newsletter.title }}">
          <div class="carousel-caption">
            <span>最新電子報</span>
            <h3>{{ latest_newsletter.title }}</h3>
          </div>
        </a>
      </div>
    {% endif %}

  </div>

  <div class="home-carousel-dots"></div>
</div>

<script type="module">
  import {mountCarousel} from '/news/home-carousel.mjs?v=swipe1';
  const root=document.getElementById('carousel');
  const slides=root.querySelectorAll('.carousel-slide');
  root.hidden=!slides.length;
  slides[0]?.classList.add('active');
  if(slides.length>1){
    const dots=root.querySelector('.home-carousel-dots');
    slides.forEach((slide,i)=>{
      const dot=document.createElement('button');
      dot.type='button';
      dot.className='home-carousel-dot';
      dot.setAttribute('aria-label','切換到第 '+(i+1)+' 張');
      dots.append(dot);
    });
    mountCarousel(root,{interval:3000});
  }
</script>

<script>
const auth = firebase.auth();

auth.onAuthStateChanged(function(user) {
  if (!user) {
    window.location.replace("/login/");
    return;
  }

  const memberEmail = document.getElementById("memberEmail");
  if (memberEmail) {
    memberEmail.textContent = user.email;
  }
});

function logoutMember() {
  auth.signOut().then(function() {
    window.location.replace("/login/");
  });
}
</script>
