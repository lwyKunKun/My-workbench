package com.workbench.infra.sys;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface SysUserJpa extends JpaRepository<SysUserEntity, Long> {
    Optional<SysUserEntity> findByUserNameAndDelFlag(String userName, String delFlag);

    /** 同名软删行与新建行可并存（partial 唯一索引），场景端状态校验取最新一行判定 */
    Optional<SysUserEntity> findFirstByUserNameOrderByUserIdDesc(String userName);

    Optional<SysUserEntity> findByPhonenumberAndDelFlag(String phonenumber, String delFlag);

    @Query("""
        select u from SysUserEntity u
        where u.delFlag = '0'
          and (:keyword is null or :keyword = ''
               or lower(u.userName) like lower(concat('%', cast(:keyword as string), '%'))
               or lower(u.nickName) like lower(concat('%', cast(:keyword as string), '%'))
               or u.phonenumber like concat('%', cast(:keyword as string), '%'))
          and (:status is null or :status = '' or u.status = :status)
        order by u.userId asc
        """)
    Page<SysUserEntity> search(@Param("keyword") String keyword,
                               @Param("status") String status,
                               Pageable pageable);

    boolean existsByUserNameAndDelFlag(String userName, String delFlag);

    boolean existsByPhonenumberAndDelFlag(String phonenumber, String delFlag);

    @Query("""
        select case when count(u) > 0 then true else false end from SysUserEntity u
        where u.delFlag = '0' and u.phonenumber = :phone and u.userId <> :userId
        """)
    boolean existsOtherByPhonenumber(@Param("phone") String phone, @Param("userId") Long userId);
}
