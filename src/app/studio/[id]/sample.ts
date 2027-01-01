// What a new page starts as: enough to show a picture, the talk and a memory.
export const sample = `import { story, useSave, Image } from "fever";

// 처음 글이에요. 마음대로 고치고 늘려 보세요.
const posts = story.cast.slice(0, 5).map((person, i) => ({
  id: i,
  who: person.name,
  text: ["오늘 날씨 좋다.", "할 말은 많은데 안 할래.", "누가 내 빵 먹었어?"][i % 3],
}));

export default function Page() {
  // 이 대화에만 남는 기록이에요. 다시 들어와도 그대로예요.
  const [liked, setLiked] = useSave([]);
  const toggle = (id) =>
    setLiked(liked.includes(id) ? liked.filter((x) => x !== id) : [...liked, id]);

  return (
    <main style={{ minHeight: "100vh", background: "#f3f6f5", color: "#14201e" }}>
      {posts.map((post) => (
        <article
          key={post.id}
          style={{ display: "flex", gap: 12, padding: 16, borderBottom: "1px solid #d9e2df" }}
        >
          <Image
            name={post.who}
            style={{ width: 44, height: 44, borderRadius: 22, objectFit: "cover", objectPosition: "50% 0", background: "#d9e2df", flexShrink: 0 }}
          />
          <div style={{ flex: 1 }}>
            <b>{post.who}</b>
            <p style={{ margin: "2px 0 8px" }}>{post.text}</p>
            <button
              onClick={() => toggle(post.id)}
              style={{ border: 0, background: "none", padding: "8px 0", color: liked.includes(post.id) ? "#d12f6f" : "#6b7a77" }}
            >
              {liked.includes(post.id) ? "♥ 좋아요" : "♡ 좋아요"}
            </button>
          </div>
        </article>
      ))}
      <p style={{ padding: 20, textAlign: "center", color: "#6b7a77" }}>
        {story.player}님의 {story.round}회차
      </p>
    </main>
  );
}
`;
