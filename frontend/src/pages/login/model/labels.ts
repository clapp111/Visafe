import type { UiLanguage } from "@/shared/i18n";

const ko = {
  breadcrumb: "현재 위치",
  home: "홈",
  title: "로그인",
  description:
    "고용주·근로자·감독 기관 모두 통합 로그인(Keycloak) 계정으로 로그인합니다. 같은 계정을 쓰는 다른 서비스에 이미 로그인했다면 다시 입력하지 않아도 됩니다.",
  submit: "통합 로그인으로 계속",
  submitting: "로그인 화면으로 이동하는 중",
  failedHint:
    "Visafe에 등록된 계정인지 확인하거나, 잠시 후 다시 시도해 주세요.",
  loginUnavailable: "로그인에 실패했습니다.",
  guestHint: "계약이 유효한지만 확인하려면 로그인하지 않아도 됩니다.",
  guestLink: "확인번호로 계약 조회",
};

export type LoginLabels = typeof ko;

/** 로그인 화면 문구 */
export const LOGIN_LABELS = {
  ko,
  vi: {
    breadcrumb: "Vị trí hiện tại",
    home: "Trang chủ",
    title: "Đăng nhập",
    description:
      "Người sử dụng lao động, người lao động và cơ quan giám sát đều đăng nhập bằng tài khoản đăng nhập hợp nhất (Keycloak). Nếu đã đăng nhập dịch vụ khác dùng cùng tài khoản, bạn không cần nhập lại.",
    submit: "Tiếp tục với đăng nhập hợp nhất",
    submitting: "Đang chuyển đến màn hình đăng nhập",
    failedHint:
      "Hãy kiểm tra tài khoản đã được đăng ký trong Visafe hoặc thử lại sau.",
    loginUnavailable: "Đăng nhập không thành công.",
    guestHint:
      "Nếu chỉ cần kiểm tra hợp đồng còn hiệu lực, bạn không cần đăng nhập.",
    guestLink: "Tra cứu hợp đồng bằng mã xác nhận",
  },
} satisfies Record<UiLanguage, LoginLabels>;
