import type { Topic } from '../../../../core/domain/taxonomy';
import type { TopicTreeNode } from '../../../../core/services/taxonomyService';

export const LAYOUT_TAB_KEYS = [
  'slides',
  'shelves',
  'pages',
  'announcements',
] as const;

export type LayoutTabKey = (typeof LAYOUT_TAB_KEYS)[number];

export interface LayoutFeedback {
  variant: 'success' | 'error';
  message: string;
}

export interface LayoutTabSharedProps {
  onFeedback: (feedback: LayoutFeedback | null) => void;
}

export interface FlattenedTopicOption {
  id: number;
  label: string;
}

export function buildTopicTreeNodes(
  allTopics: readonly Topic[],
  parentId: number | null = null,
  depth = 0,
): TopicTreeNode[] {
  const children = allTopics
    .filter((item) => item.isActive && item.parentId === parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  return children.map((topic) => ({
    topic,
    depth,
    contentCount: 0,
    totalSubtreeContentCount: 0,
    children: buildTopicTreeNodes(allTopics, topic.id, depth + 1),
  }));
}

export function flattenTopicTree(
  nodes: readonly TopicTreeNode[],
  depth = 0,
  acc: FlattenedTopicOption[] = [],
): FlattenedTopicOption[] {
  for (const node of nodes) {
    const prefix = depth > 0 ? `${'— '.repeat(depth)}` : '';
    acc.push({ id: node.topic.id, label: `${prefix}${node.topic.name}` });
    if (node.children.length > 0) {
      flattenTopicTree(node.children, depth + 1, acc);
    }
  }
  return acc;
}
