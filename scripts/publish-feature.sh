#!/bin/sh
# Publish the exact revision that passed the project's delivery checks.
set -eu

stop() {
  printf '%s\n' "$1" >&2
  exit 1
}

branch=$(git symbolic-ref --quiet --short HEAD) || stop '请先切换到已验收的 feature 分支。'
case "$branch" in
  feature/*) ;;
  *) stop '仅支持从 feature/* 发布。' ;;
esac

remote=$(git remote get-url --push --all origin)
case "$remote" in
  https://github.com/VodkaPeach/Kapsule|https://github.com/VodkaPeach/Kapsule.git|git@github.com:VodkaPeach/Kapsule.git) ;;
  *) stop '请核对 origin 的推送地址，目标必须是 VodkaPeach/Kapsule。' ;;
esac

sha=$(git rev-parse HEAD)
[ "$#" -eq 1 ] && [ "$1" = "$sha" ] || stop '请提供已验收的当前提交完整 SHA。'
changes=$(git status --porcelain)
[ -z "$changes" ] || stop '工作区还有未提交的修改。'

git fetch --no-tags "$remote" refs/heads/main
git merge-base --is-ancestor FETCH_HEAD "$sha" || stop '请先整合远端 main 并重新验收。'
git push --atomic origin "$sha:refs/heads/$branch" "$sha:refs/heads/main"

refs=$(git ls-remote --heads "$remote" "refs/heads/$branch" refs/heads/main)
for name in "$branch" main; do
  expected=$(printf '%s\trefs/heads/%s' "$sha" "$name")
  printf '%s\n' "$refs" | grep -Fxq "$expected" || stop "请核对远端 $name 的提交。"
done
printf '%s 和 main 已同步到 %s。\n' "$branch" "$sha"
